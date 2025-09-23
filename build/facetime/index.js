#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { exec } from 'child_process';
import { promisify } from 'util';
const execAsync = promisify(exec);
const server = new Server({
    name: 'facetime-mcp-server',
    version: '1.0.0',
}, {
    capabilities: {
        tools: {},
    },
});
// Helper function to run AppleScript
async function runAppleScript(script) {
    try {
        const { stdout } = await execAsync(`osascript -e '${script.replace(/'/g, "\\'")}'`);
        return stdout.trim();
    }
    catch (error) {
        throw new McpError(ErrorCode.InternalError, `AppleScript error: ${error.message}`);
    }
}
// Tool schemas
const StartCallSchema = z.object({
    contact: z.string().describe('Contact name, phone number, or email address to call')
});
const StartVideoCallSchema = z.object({
    contact: z.string().describe('Contact name, phone number, or email address to video call')
});
server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
        tools: [
            {
                name: 'start_facetime_call',
                description: 'Start a FaceTime video call with a contact',
                inputSchema: {
                    type: 'object',
                    properties: {
                        contact: {
                            type: 'string',
                            description: 'Contact name, phone number, or email address to call'
                        }
                    },
                    required: ['contact']
                },
            },
            {
                name: 'start_facetime_audio_call',
                description: 'Start a FaceTime audio call with a contact',
                inputSchema: {
                    type: 'object',
                    properties: {
                        contact: {
                            type: 'string',
                            description: 'Contact name, phone number, or email address to call'
                        }
                    },
                    required: ['contact']
                },
            },
            {
                name: 'check_facetime_status',
                description: 'Check if FaceTime is available and get current call status',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'end_current_call',
                description: 'End the current FaceTime call',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'toggle_mute',
                description: 'Toggle mute/unmute for the current FaceTime call',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'toggle_video',
                description: 'Toggle video on/off for the current FaceTime call',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            }
        ],
    };
});
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    switch (name) {
        case 'start_facetime_call': {
            const { contact } = StartCallSchema.parse(args);
            // Try to start a FaceTime video call
            const script = `
        try
          tell application "FaceTime"
            activate
            delay 1
          end tell
          
          -- Check if contact is an email or phone number
          if "${contact}" contains "@" then
            -- Email address
            set callCommand to "facetime://" & "${contact}"
          else if "${contact}" contains only "0123456789+-() " then
            -- Phone number
            set callCommand to "facetime://" & "${contact}"
          else
            -- Contact name - try to find in Contacts
            tell application "Contacts"
              set matchingPeople to people whose name contains "${contact}"
              if length of matchingPeople > 0 then
                set firstMatch to item 1 of matchingPeople
                set phoneNumbers to phones of firstMatch
                if length of phoneNumbers > 0 then
                  set phoneNumber to value of item 1 of phoneNumbers
                  set callCommand to "facetime://" & phoneNumber
                else
                  return "No phone number found for contact: ${contact}"
                end if
              else
                return "Contact not found: ${contact}"
              end if
            end tell
          end if
          
          -- Open the FaceTime URL
          open location callCommand
          return "Starting FaceTime video call with ${contact}"
        on error errMsg
          return "Error starting FaceTime call: " & errMsg
        end try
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
        case 'start_facetime_audio_call': {
            const { contact } = StartVideoCallSchema.parse(args);
            // Try to start a FaceTime audio call
            const script = `
        try
          tell application "FaceTime"
            activate
            delay 1
          end tell
          
          -- Check if contact is an email or phone number
          if "${contact}" contains "@" then
            -- Email address
            set callCommand to "facetime-audio://" & "${contact}"
          else if "${contact}" contains only "0123456789+-() " then
            -- Phone number
            set callCommand to "facetime-audio://" & "${contact}"
          else
            -- Contact name - try to find in Contacts
            tell application "Contacts"
              set matchingPeople to people whose name contains "${contact}"
              if length of matchingPeople > 0 then
                set firstMatch to item 1 of matchingPeople
                set phoneNumbers to phones of firstMatch
                if length of phoneNumbers > 0 then
                  set phoneNumber to value of item 1 of phoneNumbers
                  set callCommand to "facetime-audio://" & phoneNumber
                else
                  return "No phone number found for contact: ${contact}"
                end if
              else
                return "Contact not found: ${contact}"
              end if
            end tell
          end if
          
          -- Open the FaceTime URL
          open location callCommand
          return "Starting FaceTime audio call with ${contact}"
        on error errMsg
          return "Error starting FaceTime audio call: " & errMsg
        end try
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
        case 'check_facetime_status': {
            const script = `
        try
          tell application "System Events"
            if (name of processes) contains "FaceTime" then
              set isRunning to true
            else
              set isRunning to false
            end if
          end tell
          
          if isRunning then
            tell application "FaceTime"
              -- Try to get current call status
              return "FaceTime is running and available"
            end tell
          else
            return "FaceTime is not currently running"
          end if
        on error errMsg
          return "Error checking FaceTime status: " & errMsg
        end try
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
        case 'end_current_call': {
            const script = `
        try
          tell application "FaceTime"
            activate
            delay 0.5
          end tell
          
          -- Use keyboard shortcut to end call (Command+E)
          tell application "System Events"
            key code 14 using command down
          end tell
          
          return "Attempted to end current FaceTime call"
        on error errMsg
          return "Error ending call: " & errMsg
        end try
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
        case 'toggle_mute': {
            const script = `
        try
          tell application "FaceTime"
            activate
            delay 0.5
          end tell
          
          -- Use keyboard shortcut to toggle mute (Command+Shift+M)
          tell application "System Events"
            key code 46 using {command down, shift down}
          end tell
          
          return "Toggled mute for current FaceTime call"
        on error errMsg
          return "Error toggling mute: " & errMsg
        end try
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
        case 'toggle_video': {
            const script = `
        try
          tell application "FaceTime"
            activate
            delay 0.5
          end tell
          
          -- Use keyboard shortcut to toggle video (Command+Shift+V)
          tell application "System Events"
            key code 9 using {command down, shift down}
          end tell
          
          return "Toggled video for current FaceTime call"
        on error errMsg
          return "Error toggling video: " & errMsg
        end try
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
    console.error('FaceTime MCP Server running on stdio');
}
main().catch((error) => {
    console.error('Fatal error in main():', error);
    process.exit(1);
});
//# sourceMappingURL=index.js.map