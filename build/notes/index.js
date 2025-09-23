#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { exec } from 'child_process';
import { promisify } from 'util';
import { writeFileSync, unlinkSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
const execAsync = promisify(exec);
const server = new Server({
    name: 'notes-mcp-server',
    version: '1.0.0',
}, {
    capabilities: {
        tools: {},
    },
});
// Helper function to run AppleScript
async function runAppleScript(script) {
    try {
        // Write script to temporary file to avoid shell escaping issues
        const tempFile = join(tmpdir(), `applescript-${Date.now()}.scpt`);
        writeFileSync(tempFile, script, 'utf8');
        try {
            const { stdout } = await execAsync(`osascript "${tempFile}"`);
            return stdout.trim();
        }
        finally {
            unlinkSync(tempFile);
        }
    }
    catch (error) {
        throw new McpError(ErrorCode.InternalError, `AppleScript error: ${error.message}`);
    }
}
// Tool schemas
const CreateNoteSchema = z.object({
    title: z.string().describe('Title of the note'),
    content: z.string().describe('Content/body of the note'),
    folder: z.string().optional().describe('Folder name to store the note (optional)')
});
const SearchNotesSchema = z.object({
    query: z.string().describe('Search query to find notes')
});
const UpdateNoteSchema = z.object({
    title: z.string().describe('Title of the note to update'),
    newContent: z.string().describe('New content for the note')
});
const DeleteNoteSchema = z.object({
    title: z.string().describe('Title of the note to delete')
});
const GetNoteSchema = z.object({
    title: z.string().describe('Title of the note to retrieve')
});
server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
        tools: [
            {
                name: 'list_notes',
                description: 'Get a list of all notes',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'create_note',
                description: 'Create a new note in Apple Notes',
                inputSchema: {
                    type: 'object',
                    properties: {
                        title: {
                            type: 'string',
                            description: 'Title of the note'
                        },
                        content: {
                            type: 'string',
                            description: 'Content/body of the note'
                        },
                        folder: {
                            type: 'string',
                            description: 'Folder name to store the note (optional)'
                        }
                    },
                    required: ['title', 'content']
                },
            },
            {
                name: 'get_note',
                description: 'Get the content of a specific note by title',
                inputSchema: {
                    type: 'object',
                    properties: {
                        title: {
                            type: 'string',
                            description: 'Title of the note to retrieve'
                        }
                    },
                    required: ['title']
                },
            },
            {
                name: 'search_notes',
                description: 'Search for notes containing specific text',
                inputSchema: {
                    type: 'object',
                    properties: {
                        query: {
                            type: 'string',
                            description: 'Search query to find notes'
                        }
                    },
                    required: ['query']
                },
            },
            {
                name: 'update_note',
                description: 'Update the content of an existing note',
                inputSchema: {
                    type: 'object',
                    properties: {
                        title: {
                            type: 'string',
                            description: 'Title of the note to update'
                        },
                        newContent: {
                            type: 'string',
                            description: 'New content for the note'
                        }
                    },
                    required: ['title', 'newContent']
                },
            },
            {
                name: 'delete_note',
                description: 'Delete a note by title',
                inputSchema: {
                    type: 'object',
                    properties: {
                        title: {
                            type: 'string',
                            description: 'Title of the note to delete'
                        }
                    },
                    required: ['title']
                },
            },
            {
                name: 'list_folders',
                description: 'Get a list of all note folders',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'create_folder',
                description: 'Create a new folder in Apple Notes',
                inputSchema: {
                    type: 'object',
                    properties: {
                        name: {
                            type: 'string',
                            description: 'Name of the folder to create'
                        }
                    },
                    required: ['name']
                },
            }
        ],
    };
});
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    switch (name) {
        case 'list_notes': {
            const script = `
        tell application "Notes"
          set noteList to {}
          set noteCount to count of notes
          if noteCount > 0 then
            repeat with i from 1 to noteCount
              if i > 20 then exit repeat
              try
                set aNote to note i
                set noteTitle to name of aNote
                set end of noteList to noteTitle
              on error
                set end of noteList to "Note " & i & " (error reading)"
              end try
            end repeat
          end if
          
          if length of noteList = 0 then
            return "No notes found"
          else
            set AppleScript's text item delimiters to "\\n"
            set noteString to noteList as string
            set AppleScript's text item delimiters to ""
            return "Found " & (length of noteList) & " notes:\\n" & noteString
          end if
        end tell
      `;
            const result = await runAppleScript(script);
            return {
                content: [
                    {
                        type: 'text',
                        text: `Notes:\\n${result}`,
                    },
                ],
            };
        }
        case 'create_note': {
            const { title, content, folder } = CreateNoteSchema.parse(args);
            // Escape quotes in title and content for AppleScript
            const escapedTitle = title.replace(/"/g, '\\"');
            const escapedContent = content.replace(/"/g, '\\"');
            let script;
            if (folder) {
                const escapedFolder = folder.replace(/"/g, '\\"');
                script = `
          tell application "Notes"
            tell folder "${escapedFolder}"
              make new note with properties {name:"${escapedTitle}", body:"${escapedContent}"}
            end tell
            return "Note '${escapedTitle}' created in folder '${escapedFolder}'"
          end tell
        `;
            }
            else {
                script = `
          tell application "Notes"
            make new note with properties {name:"${escapedTitle}", body:"${escapedContent}"}
            return "Note '${escapedTitle}' created"
          end tell
        `;
            }
            const result = await runAppleScript(script);
            return {
                content: [
                    {
                        type: 'text',
                        text: result,
                    },
                ],
            };
        }
        case 'get_note': {
            const { title } = GetNoteSchema.parse(args);
            const script = `
        tell application "Notes"
          repeat with aNote in notes
            if name of aNote is "${title}" then
              return body of aNote
            end if
          end repeat
          return "Note '${title}' not found"
        end tell
      `;
            const result = await runAppleScript(script);
            return {
                content: [
                    {
                        type: 'text',
                        text: `Note "${title}":\\n${result}`,
                    },
                ],
            };
        }
        case 'search_notes': {
            const { query } = SearchNotesSchema.parse(args);
            const script = `
        tell application "Notes"
          set searchResults to {}
          repeat with aNote in notes
            if (name of aNote contains "${query}") or (body of aNote contains "${query}") then
              set noteTitle to name of aNote
              set noteFolder to name of folder of aNote
              set end of searchResults to noteTitle & " (in " & noteFolder & ")"
            end if
          end repeat
          if length of searchResults > 0 then
            return my list_to_string(searchResults, "\\n")
          else
            return "No notes found containing: ${query}"
          end if
        end tell
        
        on list_to_string(lst, delim)
          set AppleScript's text item delimiters to delim
          set str to lst as string
          set AppleScript's text item delimiters to ""
          return str
        end list_to_string
      `;
            const result = await runAppleScript(script);
            return {
                content: [
                    {
                        type: 'text',
                        text: `Search results for "${query}":\\n${result}`,
                    },
                ],
            };
        }
        case 'update_note': {
            const { title, newContent } = UpdateNoteSchema.parse(args);
            const script = `
        tell application "Notes"
          repeat with aNote in notes
            if name of aNote is "${title}" then
              set body of aNote to "${newContent}"
              return "Note '${title}' updated successfully"
            end if
          end repeat
          return "Note '${title}' not found"
        end tell
      `;
            const result = await runAppleScript(script);
            return {
                content: [
                    {
                        type: 'text',
                        text: result,
                    },
                ],
            };
        }
        case 'delete_note': {
            const { title } = DeleteNoteSchema.parse(args);
            const script = `
        tell application "Notes"
          repeat with aNote in notes
            if name of aNote is "${title}" then
              delete aNote
              return "Note '${title}' deleted successfully"
            end if
          end repeat
          return "Note '${title}' not found"
        end tell
      `;
            const result = await runAppleScript(script);
            return {
                content: [
                    {
                        type: 'text',
                        text: result,
                    },
                ],
            };
        }
        case 'list_folders': {
            const script = `
        tell application "Notes"
          set folderList to {}
          repeat with aFolder in folders
            set end of folderList to name of aFolder
          end repeat
          return my list_to_string(folderList, "\\n")
        end tell
        
        on list_to_string(lst, delim)
          set AppleScript's text item delimiters to delim
          set str to lst as string
          set AppleScript's text item delimiters to ""
          return str
        end list_to_string
      `;
            const result = await runAppleScript(script);
            return {
                content: [
                    {
                        type: 'text',
                        text: `Folders:\\n${result}`,
                    },
                ],
            };
        }
        case 'create_folder': {
            const { name: folderName } = z.object({ name: z.string() }).parse(args);
            const script = `
        tell application "Notes"
          make new folder with properties {name:"${folderName}"}
          return "Folder '${folderName}' created successfully"
        end tell
      `;
            const result = await runAppleScript(script);
            return {
                content: [
                    {
                        type: 'text',
                        text: result,
                    },
                ],
            };
        }
        default:
            throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
    }
});
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error('Notes MCP Server running on stdio');
}
main().catch((error) => {
    console.error('Fatal error in main():', error);
    process.exit(1);
});
//# sourceMappingURL=index.js.map