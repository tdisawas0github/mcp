#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { exec } from 'child_process';
import { promisify } from 'util';
const execAsync = promisify(exec);
const server = new Server({
    name: 'apple-music-mcp-server',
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
// Check if Apple Music is running
async function isAppleMusicRunning() {
    try {
        const script = 'tell application "System Events" to (name of processes) contains "Music"';
        const result = await runAppleScript(script);
        return result === 'true';
    }
    catch {
        return false;
    }
}
// Tool schemas
const SetVolumeSchema = z.object({
    volume: z.number().min(0).max(100).describe('Volume level from 0 to 100')
});
const PlayTrackSchema = z.object({
    name: z.string().describe('Name of the track to play')
});
const SearchTrackSchema = z.object({
    query: z.string().describe('Search query for tracks')
});
const SetShuffleSchema = z.object({
    enabled: z.boolean().describe('Enable or disable shuffle')
});
const SetRepeatSchema = z.object({
    mode: z.enum(['off', 'one', 'all']).describe('Repeat mode: off, one track, or all')
});
server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
        tools: [
            {
                name: 'get_current_track',
                description: 'Get information about the currently playing track in Apple Music',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'play_pause',
                description: 'Toggle play/pause in Apple Music',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'next_track',
                description: 'Skip to the next track in Apple Music',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'previous_track',
                description: 'Go to the previous track in Apple Music',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'set_volume',
                description: 'Set the volume level in Apple Music (0-100)',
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
                description: 'Get a list of user playlists from Apple Music',
                inputSchema: {
                    type: 'object',
                    properties: {},
                },
            },
            {
                name: 'play_playlist',
                description: 'Play a specific playlist by name',
                inputSchema: {
                    type: 'object',
                    properties: {
                        name: {
                            type: 'string',
                            description: 'Name of the playlist to play'
                        }
                    },
                    required: ['name']
                },
            },
            {
                name: 'search_tracks',
                description: 'Search for tracks in Apple Music library',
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
                description: 'Enable or disable shuffle mode in Apple Music',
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
                description: 'Set repeat mode in Apple Music',
                inputSchema: {
                    type: 'object',
                    properties: {
                        mode: {
                            type: 'string',
                            enum: ['off', 'one', 'all'],
                            description: 'Repeat mode: off, one track, or all'
                        }
                    },
                    required: ['mode']
                },
            },
            {
                name: 'get_library_stats',
                description: 'Get statistics about the Apple Music library',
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
    // Check if Apple Music is running for most operations
    if (!(await isAppleMusicRunning())) {
        throw new McpError(ErrorCode.InternalError, 'Apple Music is not running. Please open Apple Music first.');
    }
    switch (name) {
        case 'get_current_track': {
            const script = `
        tell application "Music"
          if player state is playing or player state is paused then
            set trackName to name of current track
            set artistName to artist of current track
            set albumName to album of current track
            set trackDuration to duration of current track
            set playerPosition to player position
            set playerState to player state as string
            
            return "Track: " & trackName & "\\nArtist: " & artistName & "\\nAlbum: " & albumName & "\\nDuration: " & trackDuration & " seconds\\nPosition: " & playerPosition & " seconds\\nState: " & playerState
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
            const script = 'tell application "Music" to playpause';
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
            const script = 'tell application "Music" to next track';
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
            const script = 'tell application "Music" to previous track';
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
            const script = `tell application "Music" to set sound volume to ${volume}`;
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
        tell application "Music"
          set playlistNames to {}
          repeat with aPlaylist in playlists
            if name of aPlaylist is not "Library" and name of aPlaylist is not "Music" then
              set end of playlistNames to name of aPlaylist
            end if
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
        case 'play_playlist': {
            const { name: playlistName } = PlayTrackSchema.parse(args);
            const script = `
        tell application "Music"
          try
            play playlist "${playlistName}"
            return "Playing playlist: ${playlistName}"
          on error
            return "Playlist '${playlistName}' not found"
          end try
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
        case 'search_tracks': {
            const { query } = SearchTrackSchema.parse(args);
            const script = `
        tell application "Music"
          set searchResults to {}
          set foundTracks to search library for "${query}"
          repeat with aTrack in foundTracks
            try
              set trackInfo to (name of aTrack) & " by " & (artist of aTrack)
              set end of searchResults to trackInfo
            on error
              -- Skip tracks with missing info
            end try
          end repeat
          if length of searchResults > 0 then
            return my list_to_string(searchResults, "\\n")
          else
            return "No tracks found for: ${query}"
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
        case 'set_shuffle': {
            const { enabled } = SetShuffleSchema.parse(args);
            const script = `tell application "Music" to set shuffle enabled to ${enabled}`;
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
            const script = `tell application "Music" to set song repeat to ${mode}`;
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
        case 'get_library_stats': {
            const script = `
        tell application "Music"
          set trackCount to count of tracks of library playlist 1
          set playlistCount to count of playlists
          return "Library contains " & trackCount & " tracks and " & playlistCount & " playlists"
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
    console.error('Apple Music MCP Server running on stdio');
}
main().catch((error) => {
    console.error('Fatal error in main():', error);
    process.exit(1);
});
//# sourceMappingURL=index.js.map