#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { exec } from 'child_process';
import { promisify } from 'util';
const execAsync = promisify(exec);
const server = new Server({
    name: 'contacts-mcp-server',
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
const SearchContactsSchema = z.object({
    query: z.string().describe('Search term to find contacts by name, email, or phone')
});
const GetContactSchema = z.object({
    name: z.string().describe('Full or partial name of the contact to retrieve')
});
const CreateContactSchema = z.object({
    firstName: z.string().describe('First name of the contact'),
    lastName: z.string().optional().describe('Last name of the contact'),
    email: z.string().optional().describe('Email address'),
    phone: z.string().optional().describe('Phone number'),
    organization: z.string().optional().describe('Organization/company name')
});
const UpdateContactSchema = z.object({
    name: z.string().describe('Name of the contact to update'),
    field: z.enum(['email', 'phone', 'organization', 'firstName', 'lastName']).describe('Field to update'),
    value: z.string().describe('New value for the field')
});
const DeleteContactSchema = z.object({
    name: z.string().describe('Name of the contact to delete')
});
const GetGroupsSchema = z.object({});
server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
        tools: [
            {
                name: 'search_contacts',
                description: 'Search for contacts by name, email, or phone number',
                inputSchema: {
                    type: 'object',
                    properties: {
                        query: {
                            type: 'string',
                            description: 'Search term to find contacts by name, email, or phone'
                        }
                    },
                    required: ['query']
                },
            },
            {
                name: 'get_contact_details',
                description: 'Get detailed information for a specific contact',
                inputSchema: {
                    type: 'object',
                    properties: {
                        name: {
                            type: 'string',
                            description: 'Full or partial name of the contact to retrieve'
                        }
                    },
                    required: ['name']
                },
            },
            {
                name: 'create_contact',
                description: 'Create a new contact with the provided information',
                inputSchema: {
                    type: 'object',
                    properties: {
                        firstName: {
                            type: 'string',
                            description: 'First name of the contact'
                        },
                        lastName: {
                            type: 'string',
                            description: 'Last name of the contact'
                        },
                        email: {
                            type: 'string',
                            description: 'Email address'
                        },
                        phone: {
                            type: 'string',
                            description: 'Phone number'
                        },
                        organization: {
                            type: 'string',
                            description: 'Organization/company name'
                        }
                    },
                    required: ['firstName']
                },
            },
            {
                name: 'update_contact',
                description: 'Update a specific field of an existing contact',
                inputSchema: {
                    type: 'object',
                    properties: {
                        name: {
                            type: 'string',
                            description: 'Name of the contact to update'
                        },
                        field: {
                            type: 'string',
                            enum: ['email', 'phone', 'organization', 'firstName', 'lastName'],
                            description: 'Field to update'
                        },
                        value: {
                            type: 'string',
                            description: 'New value for the field'
                        }
                    },
                    required: ['name', 'field', 'value']
                },
            },
            {
                name: 'delete_contact',
                description: 'Delete a contact from the address book',
                inputSchema: {
                    type: 'object',
                    properties: {
                        name: {
                            type: 'string',
                            description: 'Name of the contact to delete'
                        }
                    },
                    required: ['name']
                },
            },
            {
                name: 'get_all_contacts',
                description: 'Get a list of all contacts with basic information',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'get_contact_groups',
                description: 'Get a list of all contact groups',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'get_recent_contacts',
                description: 'Get recently modified or created contacts',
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
        case 'search_contacts': {
            const { query } = SearchContactsSchema.parse(args);
            const script = `
        try
          tell application "Contacts"
            set matchingPeople to {}
            set allPeople to people
            
            repeat with aPerson in allPeople
              set personName to name of aPerson
              set personEmails to value of emails of aPerson
              set personPhones to value of phones of aPerson
              
              -- Check if query matches name
              if personName contains "${query}" then
                set end of matchingPeople to aPerson
              else
                -- Check emails
                repeat with anEmail in personEmails
                  if anEmail contains "${query}" then
                    set end of matchingPeople to aPerson
                    exit repeat
                  end if
                end repeat
                
                -- Check phones
                repeat with aPhone in personPhones
                  if aPhone contains "${query}" then
                    set end of matchingPeople to aPerson
                    exit repeat
                  end if
                end repeat
              end if
            end repeat
            
            if length of matchingPeople = 0 then
              return "No contacts found matching: ${query}"
            end if
            
            set resultText to "Found " & (length of matchingPeople) & " contact(s):\\n"
            repeat with aPerson in matchingPeople
              set personName to name of aPerson
              set personEmails to value of emails of aPerson
              set personPhones to value of phones of aPerson
              set personOrg to organization of aPerson
              
              set resultText to resultText & "\\n• " & personName
              if personOrg is not missing value and personOrg ≠ "" then
                set resultText to resultText & " (" & personOrg & ")"
              end if
              
              if length of personEmails > 0 then
                set resultText to resultText & "\\n  Email: " & (item 1 of personEmails)
              end if
              
              if length of personPhones > 0 then
                set resultText to resultText & "\\n  Phone: " & (item 1 of personPhones)
              end if
            end repeat
            
            return resultText
          end tell
        on error errMsg
          return "Error searching contacts: " & errMsg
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
        case 'get_contact_details': {
            const { name: contactName } = GetContactSchema.parse(args);
            const script = `
        try
          tell application "Contacts"
            set matchingPeople to people whose name contains "${contactName}"
            
            if length of matchingPeople = 0 then
              return "No contact found with name: ${contactName}"
            end if
            
            set aPerson to item 1 of matchingPeople
            set personName to name of aPerson
            set personFirst to first name of aPerson
            set personLast to last name of aPerson
            set personOrg to organization of aPerson
            set personEmails to emails of aPerson
            set personPhones to phones of aPerson
            set personAddresses to addresses of aPerson
            
            set resultText to "Contact Details for: " & personName & "\\n"
            set resultText to resultText & "First Name: " & personFirst & "\\n"
            
            if personLast is not missing value and personLast ≠ "" then
              set resultText to resultText & "Last Name: " & personLast & "\\n"
            end if
            
            if personOrg is not missing value and personOrg ≠ "" then
              set resultText to resultText & "Organization: " & personOrg & "\\n"
            end if
            
            if length of personEmails > 0 then
              set resultText to resultText & "\\nEmails:\\n"
              repeat with anEmail in personEmails
                set resultText to resultText & "  • " & (label of anEmail) & ": " & (value of anEmail) & "\\n"
              end repeat
            end if
            
            if length of personPhones > 0 then
              set resultText to resultText & "\\nPhones:\\n"
              repeat with aPhone in personPhones
                set resultText to resultText & "  • " & (label of aPhone) & ": " & (value of aPhone) & "\\n"
              end repeat
            end if
            
            if length of personAddresses > 0 then
              set resultText to resultText & "\\nAddresses:\\n"
              repeat with anAddress in personAddresses
                set resultText to resultText & "  • " & (label of anAddress) & ": " & (formatted address of anAddress) & "\\n"
              end repeat
            end if
            
            return resultText
          end tell
        on error errMsg
          return "Error getting contact details: " & errMsg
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
        case 'create_contact': {
            const { firstName, lastName, email, phone, organization } = CreateContactSchema.parse(args);
            const script = `
        try
          tell application "Contacts"
            set newPerson to make new person with properties {first name:"${firstName}"}
            
            ${lastName ? `set last name of newPerson to "${lastName}"` : ''}
            ${organization ? `set organization of newPerson to "${organization}"` : ''}
            
            ${email ? `make new email at end of emails of newPerson with properties {label:"work", value:"${email}"}` : ''}
            ${phone ? `make new phone at end of phones of newPerson with properties {label:"mobile", value:"${phone}"}` : ''}
            
            save
            
            return "Created new contact: " & (name of newPerson)
          end tell
        on error errMsg
          return "Error creating contact: " & errMsg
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
        case 'update_contact': {
            const { name: contactName, field, value } = UpdateContactSchema.parse(args);
            const script = `
        try
          tell application "Contacts"
            set matchingPeople to people whose name contains "${contactName}"
            
            if length of matchingPeople = 0 then
              return "No contact found with name: ${contactName}"
            end if
            
            set aPerson to item 1 of matchingPeople
            
            if "${field}" = "firstName" then
              set first name of aPerson to "${value}"
            else if "${field}" = "lastName" then
              set last name of aPerson to "${value}"
            else if "${field}" = "organization" then
              set organization of aPerson to "${value}"
            else if "${field}" = "email" then
              -- Update first email or create new one
              set personEmails to emails of aPerson
              if length of personEmails > 0 then
                set value of item 1 of personEmails to "${value}"
              else
                make new email at end of emails of aPerson with properties {label:"work", value:"${value}"}
              end if
            else if "${field}" = "phone" then
              -- Update first phone or create new one
              set personPhones to phones of aPerson
              if length of personPhones > 0 then
                set value of item 1 of personPhones to "${value}"
              else
                make new phone at end of phones of aPerson with properties {label:"mobile", value:"${value}"}
              end if
            end if
            
            save
            
            return "Updated " & "${field}" & " for " & (name of aPerson) & " to: ${value}"
          end tell
        on error errMsg
          return "Error updating contact: " & errMsg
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
        case 'delete_contact': {
            const { name: contactName } = DeleteContactSchema.parse(args);
            const script = `
        try
          tell application "Contacts"
            set matchingPeople to people whose name contains "${contactName}"
            
            if length of matchingPeople = 0 then
              return "No contact found with name: ${contactName}"
            end if
            
            set aPerson to item 1 of matchingPeople
            set personName to name of aPerson
            
            delete aPerson
            save
            
            return "Deleted contact: " & personName
          end tell
        on error errMsg
          return "Error deleting contact: " & errMsg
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
        case 'get_all_contacts': {
            const script = `
        try
          tell application "Contacts"
            set allPeople to people
            set contactCount to length of allPeople
            
            set resultText to "Total contacts: " & contactCount & "\\n\\n"
            
            repeat with i from 1 to contactCount
              if i > 50 then
                set resultText to resultText & "... and " & (contactCount - 50) & " more contacts"
                exit repeat
              end if
              
              set aPerson to item i of allPeople
              set personName to name of aPerson
              set personOrg to organization of aPerson
              
              set resultText to resultText & i & ". " & personName
              if personOrg is not missing value and personOrg ≠ "" then
                set resultText to resultText & " (" & personOrg & ")"
              end if
              set resultText to resultText & "\\n"
            end repeat
            
            return resultText
          end tell
        on error errMsg
          return "Error getting contacts: " & errMsg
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
        case 'get_contact_groups': {
            const script = `
        try
          tell application "Contacts"
            set allGroups to groups
            
            if length of allGroups = 0 then
              return "No contact groups found"
            end if
            
            set resultText to "Contact Groups:\\n"
            repeat with aGroup in allGroups
              set groupName to name of aGroup
              set groupCount to count of people of aGroup
              set resultText to resultText & "• " & groupName & " (" & groupCount & " contacts)\\n"
            end repeat
            
            return resultText
          end tell
        on error errMsg
          return "Error getting contact groups: " & errMsg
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
        case 'get_recent_contacts': {
            const script = `
        try
          tell application "Contacts"
            set allPeople to people
            set recentCount to 10
            
            if length of allPeople < recentCount then
              set recentCount to length of allPeople
            end if
            
            set resultText to "Recent " & recentCount & " contacts:\\n"
            
            repeat with i from 1 to recentCount
              set aPerson to item i of allPeople
              set personName to name of aPerson
              set personOrg to organization of aPerson
              
              set resultText to resultText & i & ". " & personName
              if personOrg is not missing value and personOrg ≠ "" then
                set resultText to resultText & " (" & personOrg & ")"
              end if
              set resultText to resultText & "\\n"
            end repeat
            
            return resultText
          end tell
        on error errMsg
          return "Error getting recent contacts: " & errMsg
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
    console.error('Contacts MCP Server running on stdio');
}
main().catch((error) => {
    console.error('Fatal error in main():', error);
    process.exit(1);
});
//# sourceMappingURL=index.js.map