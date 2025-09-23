#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { exec } from 'child_process';
import { promisify } from 'util';
const execAsync = promisify(exec);
const server = new Server({
    name: 'spotify-mcp-server',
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
// Check if Spotify is running
async function isSpotifyRunning() {
    try {
        const script = 'tell application "System Events" to (name of processes) contains "Spotify"';
        const result = await runAppleScript(script);
        return result === 'true';
    }
    catch {
        return false;
    }
}
// Tool schemas
const PlayPauseSchema = z.object({});
const NextTrackSchema = z.object({});
const PreviousTrackSchema = z.object({});
const SetVolumeSchema = z.object({
    volume: z.number().min(0).max(100).describe('Volume level from 0 to 100')
});
const PlayTrackSchema = z.object({
    uri: z.string().describe('Spotify track URI (e.g., spotify:track:4uLU6hMCjMI75M1A2tKUQC)')
});
const SearchTrackSchema = z.object({
    query: z.string().describe('Search query for tracks')
});
const SetShuffleSchema = z.object({
    enabled: z.boolean().describe('Enable or disable shuffle')
});
const SetRepeatSchema = z.object({
    mode: z.enum(['off', 'track', 'playlist']).describe('Repeat mode: off, track, or playlist')
});
server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
        tools: [
            {
                name: 'get_current_track',
                description: 'Get information about the currently playing track in Spotify',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'play_pause',
                description: 'Toggle play/pause in Spotify',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'next_track',
                description: 'Skip to the next track in Spotify',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'previous_track',
                description: 'Go to the previous track in Spotify',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'set_volume',
                description: 'Set the volume level in Spotify (0-100)',
                inputSchema: {
                    type: 'object',
                    properties: {
                        volume: {
                            type: 'number',
                            minimum: 0,
                            maximum: 100,
                            description: 'Volume level from 0 to 100'
                        }
                    },
                    required: ['volume']
                },
            },
            {
                name: 'get_playlists',
                description: 'Get a list of user playlists from Spotify (requires Spotify app to be open)',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'play_track',
                description: 'Play a specific track by Spotify URI',
                inputSchema: {
                    type: 'object',
                    properties: {
                        uri: {
                            type: 'string',
                            description: 'Spotify track URI (e.g., spotify:track:4uLU6hMCjMI75M1A2tKUQC)'
                        }
                    },
                    required: ['uri']
                },
            },
            {
                name: 'search_tracks',
                description: 'Search for tracks in Spotify',
                inputSchema: {
                    type: 'object',
                    properties: {
                        query: {
                            type: 'string',
                            description: 'Search query for tracks'
                        }
                    },
                    required: ['query']
                },
            },
            {
                name: 'set_shuffle',
                description: 'Enable or disable shuffle mode in Spotify',
                inputSchema: {
                    type: 'object',
                    properties: {
                        enabled: {
                            type: 'boolean',
                            description: 'Enable or disable shuffle'
                        }
                    },
                    required: ['enabled']
                },
            },
            {
                name: 'set_repeat',
                description: 'Set repeat mode in Spotify',
                inputSchema: {
                    type: 'object',
                    properties: {
                        mode: {
                            type: 'string',
                            enum: ['off', 'track', 'playlist'],
                            description: 'Repeat mode: off, track, or playlist'
                        }
                    },
                    required: ['mode']
                },
            }
        ],
    };
});
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    // Check if Spotify is running for most operations
    if (name !== 'search_tracks' && !(await isSpotifyRunning())) {
        throw new McpError(ErrorCode.InternalError, 'Spotify is not running. Please open Spotify first.');
    }
    switch (name) {
        case 'get_current_track': {
            const script = `
        tell application "Spotify"
          if player state is playing or player state is paused then
            set trackName to name of current track
            set artistName to artist of current track
            set albumName to album of current track
            set trackDuration to duration of current track
            set playerPosition to player position
            set playerState to player state as string
            set trackURI to spotify url of current track
            
            return "Track: " & trackName & "\\nArtist: " & artistName & "\\nAlbum: " & albumName & "\\nDuration: " & (trackDuration / 1000) & " seconds\\nPosition: " & (playerPosition / 1000) & " seconds\\nState: " & playerState & "\\nURI: " & trackURI
          else
            return "No track is currently playing"
          end if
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
        case 'play_pause': {
            const script = 'tell application "Spotify" to playpause';
            await runAppleScript(script);
            return {
                content: [
                    {
                        type: 'text',
                        text: 'Play/pause toggled successfully',
                    },
                ],
            };
        }
        case 'next_track': {
            const script = 'tell application "Spotify" to next track';
            await runAppleScript(script);
            return {
                content: [
                    {
                        type: 'text',
                        text: 'Skipped to next track',
                    },
                ],
            };
        }
        case 'previous_track': {
            const script = 'tell application "Spotify" to previous track';
            await runAppleScript(script);
            return {
                content: [
                    {
                        type: 'text',
                        text: 'Skipped to previous track',
                    },
                ],
            };
        }
        case 'set_volume': {
            const { volume } = SetVolumeSchema.parse(args);
            const script = `tell application "Spotify" to set sound volume to ${volume}`;
            await runAppleScript(script);
            return {
                content: [
                    {
                        type: 'text',
                        text: `Volume set to ${volume}%`,
                    },
                ],
            };
        }
        case 'get_playlists': {
            const script = `
        tell application "Spotify"
          set playlistNames to {}
          repeat with aPlaylist in playlists
            set end of playlistNames to name of aPlaylist
          end repeat
          return my list_to_string(playlistNames, "\\n")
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
                        text: `Available playlists:\\n${result}`,
                    },
                ],
            };
        }
        case 'play_track': {
            const { uri } = PlayTrackSchema.parse(args);
            const script = `tell application "Spotify" to play track "${uri}"`;
            await runAppleScript(script);
            return {
                content: [
                    {
                        type: 'text',
                        text: `Playing track with URI: ${uri}`,
                    },
                ],
            };
        }
        case 'search_tracks': {
            const { query } = SearchTrackSchema.parse(args);
            // Note: AppleScript doesn't provide direct search functionality
            // This is a limitation of Spotify's AppleScript interface
            return {
                content: [
                    {
                        type: 'text',
                        text: `Search functionality is limited via AppleScript. Please use Spotify's built-in search for: "${query}". You can then use the play_track tool with a specific Spotify URI.`,
                    },
                ],
            };
        }
        case 'set_shuffle': {
            const { enabled } = SetShuffleSchema.parse(args);
            const script = `tell application "Spotify" to set shuffling to ${enabled}`;
            await runAppleScript(script);
            return {
                content: [
                    {
                        type: 'text',
                        text: `Shuffle ${enabled ? 'enabled' : 'disabled'}`,
                    },
                ],
            };
        }
        case 'set_repeat': {
            const { mode } = SetRepeatSchema.parse(args);
            let repeatValue = 'false';
            if (mode === 'track')
                repeatValue = 'true';
            else if (mode === 'playlist')
                repeatValue = 'true'; // Note: AppleScript doesn't distinguish between track and playlist repeat
            const script = `tell application "Spotify" to set repeating to ${repeatValue}`;
            await runAppleScript(script);
            return {
                content: [
                    {
                        type: 'text',
                        text: `Repeat mode set to: ${mode}`,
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
    console.error('Spotify MCP Server running on stdio');
}
main().catch((error) => {
    console.error('Fatal error in main():', error);
    process.exit(1);
});
//# sourceMappingURL=index.js.map