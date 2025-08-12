P2P File Transfer Starter (LAN-only)
===================================

Quickstart (LAN-only):
1. Start the signaling server:
   cd server
   npm install
   node index.js

   The server will print an address like: ws://10.128.88.152:8080
   Use that address from devices on the same LAN.

2. Start the client (in another terminal):
   cd client
   npm install
   npm run dev

   The client reads signaling URL from VITE_SIGNALING in client/.env (already set to ws://10.128.88.152:8080).
   Open the dev server URL (printed by Vite) on both devices (mobile/desktop) and use the same room ID.

3. In one browser choose Role = Sender and click "Start as Sender"; in the other choose Receiver.
   Sender selects a file and clicks "Send file".

Notes:
- This starter is LAN-only (no TURN/STUN) for easy hotspot/WiFi testing.
- If you move to different networks or need NAT traversal, you'll need to add STUN/TURN servers to the iceServers array.
- For production use WSS/HTTPS for signaling.

Files included:
- server/: WebSocket signaling server (auto-detects local IP)
- client/: Vite + React web client (reads signaling server address from .env)

