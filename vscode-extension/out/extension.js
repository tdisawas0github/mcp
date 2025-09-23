"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MacOSMCPProvider = void 0;
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = require("vscode");
const child_process_1 = require("child_process");
const util_1 = require("util");
const path = require("path");
const execAsync = (0, util_1.promisify)(child_process_1.exec);
class MacOSMCPProvider {
    constructor(context) {
        this.context = context;
        this.mcpServers = new Map();
        this.projectPath = '';
        this.loadConfiguration();
        this.initializeMCPServers();
    }
    loadConfiguration() {
        const config = vscode.workspace.getConfiguration('macosMcp');
        this.projectPath = config.get('projectPath', '');
        if (!this.projectPath) {
            // Try to detect project path from workspace
            const workspaceFolders = vscode.workspace.workspaceFolders;
            if (workspaceFolders && workspaceFolders.length > 0) {
                const possiblePath = path.join(workspaceFolders[0].uri.fsPath, 'dist');
                this.projectPath = possiblePath;
            }
        }
    }
    initializeMCPServers() {
        if (!this.projectPath)
            return;
        const servers = [
            'spotify', 'apple-music', 'notes', 'calendar', 'facetime', 'contacts'
        ];
        servers.forEach(server => {
            this.mcpServers.set(server, {
                name: `${server}-mcp-server`,
                command: 'node',
                args: [path.join(this.projectPath, `${server}/index.js`)]
            });
        });
    }
    async handleRequest(request, context, stream, token) {
        const prompt = request.prompt.toLowerCase();
        try {
            // Parse intent and route to appropriate MCP server
            if (this.isSpotifyRequest(prompt)) {
                await this.handleSpotifyRequest(prompt, stream);
            }
            else if (this.isAppleMusicRequest(prompt)) {
                await this.handleAppleMusicRequest(prompt, stream);
            }
            else if (this.isNotesRequest(prompt)) {
                await this.handleNotesRequest(prompt, stream);
            }
            else if (this.isCalendarRequest(prompt)) {
                await this.handleCalendarRequest(prompt, stream);
            }
            else if (this.isFaceTimeRequest(prompt)) {
                await this.handleFaceTimeRequest(prompt, stream);
            }
            else if (this.isContactsRequest(prompt)) {
                await this.handleContactsRequest(prompt, stream);
            }
            else {
                stream.markdown('I can help you control your macOS apps! Try asking me to:\n\n' +
                    '• **Spotify**: "play my playlist", "pause music", "what\'s playing?"\n' +
                    '• **Apple Music**: "play jazz", "show my library stats"\n' +
                    '• **Notes**: "create a note", "search my notes"\n' +
                    '• **Calendar**: "what\'s on my calendar?", "create an event"\n' +
                    '• **FaceTime**: "call John", "start video call with mom"\n' +
                    '• **Contacts**: "find contact for Apple", "create new contact"\n');
            }
        }
        catch (error) {
            stream.markdown(`❌ Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }
    isSpotifyRequest(prompt) {
        return /spotify|play|pause|music|track|volume|playlist|shuffle|repeat/.test(prompt);
    }
    isAppleMusicRequest(prompt) {
        return /apple music|music app|library|artist/.test(prompt);
    }
    isNotesRequest(prompt) {
        return /note|notes|write|jot|memo/.test(prompt);
    }
    isCalendarRequest(prompt) {
        return /calendar|event|meeting|schedule|appointment/.test(prompt);
    }
    isFaceTimeRequest(prompt) {
        return /facetime|call|video call|phone/.test(prompt);
    }
    isContactsRequest(prompt) {
        return /contact|address book|phone number|email/.test(prompt);
    }
    async handleSpotifyRequest(prompt, stream) {
        if (prompt.includes('current') || prompt.includes('playing')) {
            const result = await this.executeCommand('spotify', 'get_current_track', {});
            stream.markdown(`🎵 **Current Track**: ${result}`);
        }
        else if (prompt.includes('play') || prompt.includes('pause')) {
            const result = await this.executeCommand('spotify', 'play_pause', {});
            stream.markdown(`🎵 ${result}`);
        }
        else if (prompt.includes('volume')) {
            const volumeMatch = prompt.match(/volume (\d+)/);
            if (volumeMatch) {
                const volume = parseInt(volumeMatch[1]);
                const result = await this.executeCommand('spotify', 'set_volume', { volume });
                stream.markdown(`🔊 ${result}`);
            }
        }
        else if (prompt.includes('search')) {
            const searchMatch = prompt.match(/search (?:for )?(.+)/);
            if (searchMatch) {
                const query = searchMatch[1];
                const result = await this.executeCommand('spotify', 'search_tracks', { query });
                stream.markdown(`🔍 **Search Results**: ${result}`);
            }
        }
    }
    async handleAppleMusicRequest(prompt, stream) {
        if (prompt.includes('current') || prompt.includes('playing')) {
            const result = await this.executeCommand('apple-music', 'get_current_track', {});
            stream.markdown(`🎶 **Current Track**: ${result}`);
        }
        else if (prompt.includes('library stats')) {
            const result = await this.executeCommand('apple-music', 'get_library_stats', {});
            stream.markdown(`📊 **Library Stats**: ${result}`);
        }
    }
    async handleNotesRequest(prompt, stream) {
        if (prompt.includes('create')) {
            const titleMatch = prompt.match(/create (?:a )?note (?:called |titled |about )?(.+)/);
            if (titleMatch) {
                const title = titleMatch[1];
                const result = await this.executeCommand('notes', 'create_note', {
                    title,
                    content: `Note created via GitHub Copilot on ${new Date().toLocaleDateString()}`
                });
                stream.markdown(`📝 ${result}`);
            }
        }
        else if (prompt.includes('search')) {
            const searchMatch = prompt.match(/search (?:notes )?(?:for )?(.+)/);
            if (searchMatch) {
                const query = searchMatch[1];
                const result = await this.executeCommand('notes', 'search_notes', { query });
                stream.markdown(`🔍 **Notes Search**: ${result}`);
            }
        }
        else if (prompt.includes('list')) {
            const result = await this.executeCommand('notes', 'list_notes', {});
            stream.markdown(`📋 **All Notes**: ${result}`);
        }
    }
    async handleCalendarRequest(prompt, stream) {
        if (prompt.includes('today')) {
            const result = await this.executeCommand('calendar', 'get_today_events', {});
            stream.markdown(`📅 **Today's Events**: ${result}`);
        }
        else if (prompt.includes('upcoming')) {
            const result = await this.executeCommand('calendar', 'get_upcoming_events', {});
            stream.markdown(`📅 **Upcoming Events**: ${result}`);
        }
        else if (prompt.includes('create event')) {
            const titleMatch = prompt.match(/create event (?:called |titled )?(.+)/);
            if (titleMatch) {
                const title = titleMatch[1];
                const result = await this.executeCommand('calendar', 'create_event', {
                    title,
                    startDate: new Date().toISOString()
                });
                stream.markdown(`📅 ${result}`);
            }
        }
    }
    async handleFaceTimeRequest(prompt, stream) {
        if (prompt.includes('call')) {
            const contactMatch = prompt.match(/call (?:with )?(.+)/);
            if (contactMatch) {
                const contact = contactMatch[1];
                const isVideo = !prompt.includes('audio');
                const action = isVideo ? 'start_facetime_call' : 'start_facetime_audio_call';
                const result = await this.executeCommand('facetime', action, { contact });
                stream.markdown(`📞 ${result}`);
            }
        }
        else if (prompt.includes('status')) {
            const result = await this.executeCommand('facetime', 'check_facetime_status', {});
            stream.markdown(`📞 **FaceTime Status**: ${result}`);
        }
    }
    async handleContactsRequest(prompt, stream) {
        if (prompt.includes('search') || prompt.includes('find')) {
            const searchMatch = prompt.match(/(?:search|find) (?:contact )?(?:for )?(.+)/);
            if (searchMatch) {
                const query = searchMatch[1];
                const result = await this.executeCommand('contacts', 'search_contacts', { query });
                stream.markdown(`👥 **Contact Search**: ${result}`);
            }
        }
        else if (prompt.includes('create contact')) {
            const nameMatch = prompt.match(/create contact (?:for )?(.+)/);
            if (nameMatch) {
                const firstName = nameMatch[1];
                const result = await this.executeCommand('contacts', 'create_contact', { firstName });
                stream.markdown(`👤 ${result}`);
            }
        }
        else if (prompt.includes('all contacts')) {
            const result = await this.executeCommand('contacts', 'get_all_contacts', {});
            stream.markdown(`👥 **All Contacts**: ${result}`);
        }
    }
    async executeCommand(server, tool, args) {
        const serverConfig = this.mcpServers.get(server);
        if (!serverConfig) {
            throw new Error(`Server ${server} not configured`);
        }
        // Create a simple Node.js script to execute MCP command
        const script = `
      const { spawn } = require('child_process');
      const serverProcess = spawn('${serverConfig.command}', [${JSON.stringify(serverConfig.args[0])}]);
      
      const request = {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "${tool}",
          arguments: ${JSON.stringify(args)}
        }
      };
      
      serverProcess.stdin.write(JSON.stringify(request) + '\\n');
      serverProcess.stdin.end();
      
      let output = '';
      serverProcess.stdout.on('data', (data) => {
        output += data.toString();
      });
      
      serverProcess.on('close', () => {
        try {
          const response = JSON.parse(output.split('\\n').find(line => line.includes('"result"')));
          console.log(response.result.content[0].text);
        } catch (e) {
          console.log('Command executed');
        }
      });
    `;
        try {
            const { stdout } = await execAsync(`node -e "${script.replace(/"/g, '\\"')}"`);
            return stdout.trim() || 'Command executed successfully';
        }
        catch (error) {
            throw new Error(`Failed to execute ${tool}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }
}
exports.MacOSMCPProvider = MacOSMCPProvider;
function activate(context) {
    const provider = new MacOSMCPProvider(context);
    // Register as chat participant with handler function
    const participant = vscode.chat.createChatParticipant('macos-mcp', provider.handleRequest.bind(provider));
    participant.iconPath = new vscode.ThemeIcon('device-mobile');
    context.subscriptions.push(participant);
    // Register individual commands for direct access
    const commands = [
        vscode.commands.registerCommand('macos-mcp.spotify.getCurrentTrack', async () => {
            try {
                const result = await provider.executeCommand('spotify', 'get_current_track', {});
                vscode.window.showInformationMessage(`Current Track: ${result}`);
            }
            catch (error) {
                vscode.window.showErrorMessage(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
            }
        }),
        vscode.commands.registerCommand('macos-mcp.spotify.playPause', async () => {
            try {
                const result = await provider.executeCommand('spotify', 'play_pause', {});
                vscode.window.showInformationMessage(result);
            }
            catch (error) {
                vscode.window.showErrorMessage(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
            }
        }),
        vscode.commands.registerCommand('macos-mcp.notes.createNote', async () => {
            const title = await vscode.window.showInputBox({ prompt: 'Note title:' });
            if (title) {
                try {
                    const result = await provider.executeCommand('notes', 'create_note', {
                        title,
                        content: 'Created from VS Code'
                    });
                    vscode.window.showInformationMessage(result);
                }
                catch (error) {
                    vscode.window.showErrorMessage(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
                }
            }
        }),
        vscode.commands.registerCommand('macos-mcp.calendar.getTodayEvents', async () => {
            try {
                const result = await provider.executeCommand('calendar', 'get_today_events', {});
                vscode.window.showInformationMessage(`Today's Events: ${result}`);
            }
            catch (error) {
                vscode.window.showErrorMessage(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
            }
        }),
        vscode.commands.registerCommand('macos-mcp.contacts.searchContacts', async () => {
            const query = await vscode.window.showInputBox({ prompt: 'Search contacts:' });
            if (query) {
                try {
                    const result = await provider.executeCommand('contacts', 'search_contacts', { query });
                    vscode.window.showInformationMessage(`Search Results: ${result}`);
                }
                catch (error) {
                    vscode.window.showErrorMessage(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
                }
            }
        }),
        vscode.commands.registerCommand('macos-mcp.facetime.startCall', async () => {
            const contact = await vscode.window.showInputBox({ prompt: 'Contact to call:' });
            if (contact) {
                try {
                    const result = await provider.executeCommand('facetime', 'start_facetime_call', { contact });
                    vscode.window.showInformationMessage(result);
                }
                catch (error) {
                    vscode.window.showErrorMessage(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
                }
            }
        })
    ];
    context.subscriptions.push(...commands);
    vscode.window.showInformationMessage('macOS MCP Servers for GitHub Copilot activated!');
}
function deactivate() { }
//# sourceMappingURL=extension.js.map