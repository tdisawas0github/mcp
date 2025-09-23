#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { exec } from 'child_process';
import { promisify } from 'util';
const execAsync = promisify(exec);
const server = new Server({
    name: 'calendar-mcp-server',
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
const CreateEventSchema = z.object({
    title: z.string().describe('Title of the event'),
    startDate: z.string().describe('Start date and time (e.g., "2024-01-15 14:30")'),
    endDate: z.string().describe('End date and time (e.g., "2024-01-15 15:30")'),
    description: z.string().optional().describe('Description of the event'),
    location: z.string().optional().describe('Location of the event'),
    calendar: z.string().optional().describe('Calendar name (defaults to default calendar)')
});
const GetEventsSchema = z.object({
    startDate: z.string().describe('Start date to search from (e.g., "2024-01-15")'),
    endDate: z.string().describe('End date to search until (e.g., "2024-01-16")')
});
const SearchEventsSchema = z.object({
    query: z.string().describe('Search query for events')
});
const DeleteEventSchema = z.object({
    title: z.string().describe('Title of the event to delete'),
    date: z.string().describe('Date of the event (e.g., "2024-01-15")')
});
server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
        tools: [
            {
                name: 'get_today_events',
                description: 'Get all events for today',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'get_events',
                description: 'Get events for a specific date range',
                inputSchema: {
                    type: 'object',
                    properties: {
                        startDate: {
                            type: 'string',
                            description: 'Start date to search from (e.g., "2024-01-15")'
                        },
                        endDate: {
                            type: 'string',
                            description: 'End date to search until (e.g., "2024-01-16")'
                        }
                    },
                    required: ['startDate', 'endDate']
                },
            },
            {
                name: 'create_event',
                description: 'Create a new calendar event',
                inputSchema: {
                    type: 'object',
                    properties: {
                        title: {
                            type: 'string',
                            description: 'Title of the event'
                        },
                        startDate: {
                            type: 'string',
                            description: 'Start date and time (e.g., "2024-01-15 14:30")'
                        },
                        endDate: {
                            type: 'string',
                            description: 'End date and time (e.g., "2024-01-15 15:30")'
                        },
                        description: {
                            type: 'string',
                            description: 'Description of the event'
                        },
                        location: {
                            type: 'string',
                            description: 'Location of the event'
                        },
                        calendar: {
                            type: 'string',
                            description: 'Calendar name (defaults to default calendar)'
                        }
                    },
                    required: ['title', 'startDate', 'endDate']
                },
            },
            {
                name: 'search_events',
                description: 'Search for events containing specific text',
                inputSchema: {
                    type: 'object',
                    properties: {
                        query: {
                            type: 'string',
                            description: 'Search query for events'
                        }
                    },
                    required: ['query']
                },
            },
            {
                name: 'list_calendars',
                description: 'Get a list of all available calendars',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'delete_event',
                description: 'Delete an event by title and date',
                inputSchema: {
                    type: 'object',
                    properties: {
                        title: {
                            type: 'string',
                            description: 'Title of the event to delete'
                        },
                        date: {
                            type: 'string',
                            description: 'Date of the event (e.g., "2024-01-15")'
                        }
                    },
                    required: ['title', 'date']
                },
            },
            {
                name: 'get_upcoming_events',
                description: 'Get upcoming events for the next 7 days',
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
        case 'get_today_events': {
            const script = `
        tell application "Calendar"
          set todayStart to (current date)
          set time of todayStart to 0
          set todayEnd to todayStart + (24 * 60 * 60)
          
          set eventList to {}
          repeat with aCalendar in calendars
            repeat with anEvent in (events of aCalendar whose start date ≥ todayStart and start date < todayEnd)
              set eventInfo to (summary of anEvent) & " - " & (start date of anEvent as string) & " to " & (end date of anEvent as string)
              if location of anEvent is not missing value then
                set eventInfo to eventInfo & " at " & (location of anEvent)
              end if
              set end of eventList to eventInfo
            end repeat
          end repeat
          
          if length of eventList > 0 then
            return my list_to_string(eventList, "\\n")
          else
            return "No events found for today"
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
                        text: `Today's Events:\\n${result}`,
                    },
                ],
            };
        }
        case 'get_events': {
            const { startDate, endDate } = GetEventsSchema.parse(args);
            const script = `
        tell application "Calendar"
          set searchStart to date "${startDate} 00:00:00"
          set searchEnd to date "${endDate} 23:59:59"
          
          set eventList to {}
          repeat with aCalendar in calendars
            repeat with anEvent in (events of aCalendar whose start date ≥ searchStart and start date ≤ searchEnd)
              set eventInfo to (summary of anEvent) & " - " & (start date of anEvent as string) & " to " & (end date of anEvent as string)
              if location of anEvent is not missing value then
                set eventInfo to eventInfo & " at " & (location of anEvent)
              end if
              set end of eventList to eventInfo
            end repeat
          end repeat
          
          if length of eventList > 0 then
            return my list_to_string(eventList, "\\n")
          else
            return "No events found for the specified date range"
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
                        text: `Events from ${startDate} to ${endDate}:\\n${result}`,
                    },
                ],
            };
        }
        case 'create_event': {
            const { title, startDate, endDate, description, location, calendar } = CreateEventSchema.parse(args);
            let script = `
        tell application "Calendar"
          set targetCalendar to default calendar
      `;
            if (calendar) {
                script += `
          repeat with aCalendar in calendars
            if name of aCalendar is "${calendar}" then
              set targetCalendar to aCalendar
              exit repeat
            end if
          end repeat
        `;
            }
            script += `
          set newEvent to make new event at end of events of targetCalendar
          set summary of newEvent to "${title}"
          set start date of newEvent to date "${startDate}"
          set end date of newEvent to date "${endDate}"
      `;
            if (description) {
                script += `set description of newEvent to "${description}"\\n`;
            }
            if (location) {
                script += `set location of newEvent to "${location}"\\n`;
            }
            script += `
          return "Event '${title}' created successfully"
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
        case 'search_events': {
            const { query } = SearchEventsSchema.parse(args);
            const script = `
        tell application "Calendar"
          set eventList to {}
          repeat with aCalendar in calendars
            repeat with anEvent in events of aCalendar
              if (summary of anEvent contains "${query}") or (description of anEvent contains "${query}") then
                set eventInfo to (summary of anEvent) & " - " & (start date of anEvent as string)
                if location of anEvent is not missing value then
                  set eventInfo to eventInfo & " at " & (location of anEvent)
                end if
                set end of eventList to eventInfo
              end if
            end repeat
          end repeat
          
          if length of eventList > 0 then
            return my list_to_string(eventList, "\\n")
          else
            return "No events found containing: ${query}"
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
        case 'list_calendars': {
            const script = `
        tell application "Calendar"
          set calendarList to {}
          repeat with aCalendar in calendars
            set calendarInfo to (name of aCalendar) & " (" & (color of aCalendar) & ")"
            set end of calendarList to calendarInfo
          end repeat
          return my list_to_string(calendarList, "\\n")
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
                        text: `Available Calendars:\\n${result}`,
                    },
                ],
            };
        }
        case 'delete_event': {
            const { title, date } = DeleteEventSchema.parse(args);
            const script = `
        tell application "Calendar"
          set searchDate to date "${date} 00:00:00"
          set searchEndDate to searchDate + (24 * 60 * 60)
          
          repeat with aCalendar in calendars
            repeat with anEvent in (events of aCalendar whose start date ≥ searchDate and start date < searchEndDate)
              if summary of anEvent is "${title}" then
                delete anEvent
                return "Event '${title}' deleted successfully"
              end if
            end repeat
          end repeat
          
          return "Event '${title}' not found on ${date}"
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
        case 'get_upcoming_events': {
            const script = `
        tell application "Calendar"
          set todayStart to (current date)
          set time of todayStart to 0
          set weekEnd to todayStart + (7 * 24 * 60 * 60)
          
          set eventList to {}
          repeat with aCalendar in calendars
            repeat with anEvent in (events of aCalendar whose start date ≥ todayStart and start date < weekEnd)
              set eventInfo to (summary of anEvent) & " - " & (start date of anEvent as string)
              if location of anEvent is not missing value then
                set eventInfo to eventInfo & " at " & (location of anEvent)
              end if
              set end of eventList to eventInfo
            end repeat
          end repeat
          
          if length of eventList > 0 then
            return my list_to_string(eventList, "\\n")
          else
            return "No upcoming events found for the next 7 days"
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
                        text: `Upcoming Events (Next 7 Days):\\n${result}`,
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
    console.error('Calendar MCP Server running on stdio');
}
main().catch((error) => {
    console.error('Fatal error in main():', error);
    process.exit(1);
});
//# sourceMappingURL=index.js.map