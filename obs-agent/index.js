/**
 * OBS Relay Agent
 * 
 * This script runs on the machine that has OBS Studio installed.
 * It bridges the cloud dashboard with the local OBS instance.
 * 
 * Setup:
 *   1. Install OBS Studio and enable WebSocket server (Tools > obs-websocket Settings)
 *   2. Note the port (default 4455) and password
 *   3. Set environment variables below or edit the defaults
 *   4. Run: npm start
 */

const { io } = require('socket.io-client');
const OBSWebSocket = require('obs-websocket-js').default;

// ===== CONFIGURATION =====
const CONFIG = {
  // Cloud server URL — change this to your deployed server URL
  SERVER_URL: process.env.SERVER_URL || 'https://bountiful-purpose-production.up.railway.app',
  
  // OBS WebSocket settings
  OBS_HOST: process.env.OBS_HOST || 'ws://192.168.1.96:4455',
  OBS_PASSWORD: process.env.OBS_PASSWORD || 'X6kHTvvnl4PONJtE',
  
  // Reconnection settings
  RECONNECT_INTERVAL: 5000,
};

// ===== OBS CONNECTION =====
const obs = new OBSWebSocket();
let obsConnected = false;

async function connectToOBS() {
  try {
    console.log(`🎬 Connecting to OBS at ${CONFIG.OBS_HOST}...`);
    const { obsWebSocketVersion, negotiatedRpcVersion } = await obs.connect(
      CONFIG.OBS_HOST,
      CONFIG.OBS_PASSWORD || undefined
    );
    console.log(`✅ Connected to OBS v${obsWebSocketVersion} (RPC v${negotiatedRpcVersion})`);
    obsConnected = true;

    // Get current scene
    try {
      const { currentProgramSceneName } = await obs.call('GetCurrentProgramScene');
      socket.emit('obs:scene:changed', { sceneName: currentProgramSceneName });
    } catch (e) {
      console.log('Could not get current scene:', e.message);
    }

  } catch (err) {
    console.error('❌ OBS connection failed:', err.message);
    obsConnected = false;
    // Retry after delay
    setTimeout(connectToOBS, CONFIG.RECONNECT_INTERVAL);
  }
}

// Listen for OBS events
obs.on('CurrentProgramSceneChanged', (data) => {
  console.log(`🎬 Scene changed to: ${data.sceneName}`);
  socket.emit('obs:scene:changed', { sceneName: data.sceneName });
});

obs.on('ConnectionClosed', () => {
  console.log('❌ OBS connection lost, reconnecting...');
  obsConnected = false;
  setTimeout(connectToOBS, CONFIG.RECONNECT_INTERVAL);
});

// ===== CLOUD SERVER CONNECTION =====
const socket = io(CONFIG.SERVER_URL, {
  reconnection: true,
  reconnectionDelay: CONFIG.RECONNECT_INTERVAL,
  reconnectionAttempts: Infinity
});

socket.on('connect', () => {
  console.log(`📡 Connected to cloud server: ${CONFIG.SERVER_URL}`);
  socket.emit('obs:agent:identify', { 
    obsConnected,
    timestamp: new Date().toISOString()
  });
});

socket.on('disconnect', () => {
  console.log('📡 Disconnected from cloud server, will reconnect...');
});

// Handle commands from the dashboard
socket.on('obs:command', async (data) => {
  console.log(`📨 Received command: ${data.command}`, data.sceneName || '');

  if (!obsConnected) {
    socket.emit('obs:command:result', { 
      success: false, 
      error: 'OBS is not connected',
      command: data.command 
    });
    return;
  }

  try {
    let result;

    switch (data.command) {
      case 'SetCurrentProgramScene':
        result = await obs.call('SetCurrentProgramScene', { 
          sceneName: data.sceneName 
        });
        console.log(`✅ Switched to scene: ${data.sceneName}`);
        break;

      case 'TriggerMediaInput':
        // Play a media source
        result = await obs.call('TriggerMediaInputAction', {
          inputName: data.sceneName,
          mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_RESTART'
        });
        console.log(`✅ Triggered media: ${data.sceneName}`);
        break;

      case 'StopMedia':
        result = await obs.call('TriggerMediaInputAction', {
          inputName: data.sceneName,
          mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_STOP'
        });
        console.log(`✅ Stopped media: ${data.sceneName}`);
        break;

      case 'GetSceneList':
        result = await obs.call('GetSceneList');
        console.log(`✅ Got scene list: ${result.scenes.length} scenes`);
        break;

      case 'StartStreaming':
        result = await obs.call('StartStream');
        console.log('✅ Started streaming');
        break;

      case 'StopStreaming':
        result = await obs.call('StopStream');
        console.log('✅ Stopped streaming');
        break;

      case 'StartRecording':
        result = await obs.call('StartRecord');
        console.log('✅ Started recording');
        break;

      case 'StopRecording':
        result = await obs.call('StopRecord');
        console.log('✅ Stopped recording');
        break;

      default:
        // Try to call the command directly
        result = await obs.call(data.command, data.params || {});
        console.log(`✅ Executed: ${data.command}`);
    }

    socket.emit('obs:command:result', { 
      success: true, 
      command: data.command,
      result 
    });

  } catch (err) {
    console.error(`❌ Command failed: ${err.message}`);
    socket.emit('obs:command:result', { 
      success: false, 
      error: err.message,
      command: data.command 
    });
  }
});

// ===== START =====
console.log(`
╔═══════════════════════════════════════════════════╗
║         🎬 OBS Relay Agent                        ║
║         Bridging OBS ↔ Cloud Dashboard            ║
╚═══════════════════════════════════════════════════╝
`);
console.log(`Configuration:`);
console.log(`  Server URL: ${CONFIG.SERVER_URL}`);
console.log(`  OBS Host:   ${CONFIG.OBS_HOST}`);
console.log(`  OBS Pass:   ${CONFIG.OBS_PASSWORD ? '****' : '(none)'}`);
console.log('');

connectToOBS();
