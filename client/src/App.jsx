import React, { useState, useRef } from 'react';
import { createPeerConnection, computeSHA256 } from './webrtc';

// Use env var if provided (Vite) otherwise fallback to localhost.
const SIGNALING = import.meta.env.VITE_SIGNALING || 'ws://localhost:8080';
const CHUNK_SIZE = 64 * 1024; // 64KB

export default function App(){
  const [room, setRoom] = useState('room1');
  const [role, setRole] = useState('sender');
  const [status, setStatus] = useState('idle');
  const [peersCount, setPeersCount] = useState(0);
  const fileRef = useRef(null);

  const wsRef = useRef(null);
  const pcRef = useRef(null);
  const dcRef = useRef(null);
  const recvPartsRef = useRef([]);
  const metaRef = useRef(null);

  function connectSignaling(){
    const ws = new WebSocket(SIGNALING);
    ws.onopen = () => { ws.send(JSON.stringify({ type: 'join', room })); setStatus('joined'); };
    ws.onmessage = async (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'peers') setPeersCount(msg.payload.count || 0);
      if (msg.type === 'offer' && role === 'receiver') {
        await setupReceiver(ws, msg.payload);
      }
      if (msg.type === 'answer' && role === 'sender') {
        await pcRef.current.setRemoteDescription(msg.payload);
      }
      if (msg.type === 'ice' && msg.payload) {
        try { await pcRef.current.addIceCandidate(msg.payload); } catch(e){}
      }
    };
    wsRef.current = ws;
  }

  async function setupSender() {
    setStatus('creating peer');
    const ws = wsRef.current;
    const pc = createPeerConnection(null, (cand) => ws.send(JSON.stringify({ type:'ice', room, payload: cand })));
    const dc = pc.createDataChannel('file');
    dc.binaryType = 'arraybuffer';
    dc.onopen = () => setStatus('datachannel open');
    dc.onclose = () => setStatus('datachannel closed');
    dc.onmessage = (e) => {
      // can handle ACKs or control messages here
      try {
        const text = typeof e.data === 'string' ? e.data : null;
        if (text) {
          const control = JSON.parse(text);
          console.log('control:', control);
        }
      } catch(e){}
    };
    pcRef.current = pc; dcRef.current = dc;

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    ws.send(JSON.stringify({ type:'offer', room, payload: offer }));
    setStatus('offer sent');
  }

  async function setupReceiver(ws, offer) {
    setStatus('creating receiver');
    const pc = createPeerConnection((dataChannel) => {
      dataChannel.binaryType = 'arraybuffer';
      dataChannel.onmessage = handleReceiverMessage;
      dataChannel.onopen = () => setStatus('receiver datachannel open');
      dataChannel.onclose = () => setStatus('receiver datachannel closed');
      dcRef.current = dataChannel;
    }, (cand) => ws.send(JSON.stringify({ type:'ice', room, payload: cand })));

    pcRef.current = pc;
    await pc.setRemoteDescription(offer);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    ws.send(JSON.stringify({ type:'answer', room, payload: answer }));
    setStatus('answer sent');
  }

  async function sendFile(){
    const file = fileRef.current.files[0];
    if (!file) return alert('pick a file');
    if (!dcRef.current || dcRef.current.readyState !== 'open') return alert('datachannel not open');

    setStatus('computing checksum');
    const sha = await computeSHA256(file);
    setStatus('sending file');

    // send metadata first
    dcRef.current.send(JSON.stringify({ type:'meta', name: file.name, size: file.size, sha }));
    metaRef.current = { name: file.name, size: file.size, sha };

    let offset = 0;
    while (offset < file.size) {
      const chunk = file.slice(offset, offset + CHUNK_SIZE);
      const buf = await chunk.arrayBuffer();
      // simple flow control
      while (dcRef.current.bufferedAmount > CHUNK_SIZE * 8) await new Promise(r => setTimeout(r, 50));
      dcRef.current.send(buf);
      offset += buf.byteLength;
      setStatus(`sent ${Math.min(offset,file.size)} / ${file.size}`);
    }
    dcRef.current.send(JSON.stringify({ type:'done' }));
    setStatus('file sent');
  }

  function handleReceiverMessage(e){
    // control messages are strings
    if (typeof e.data === 'string'){
      try {
        const o = JSON.parse(e.data);
        if (o.type === 'meta') {
          recvPartsRef.current = [];
          metaRef.current = o;
          // initialize or show meta
          setStatus(`incoming: ${o.name} (${o.size} bytes)`);
          return;
        }
        if (o.type === 'done') {
          finishReceive();
          return;
        }
      } catch(err){ console.log('json parse err', err); }
    }
    // binary chunk
    recvPartsRef.current.push(e.data);
    setStatus(`received ${recvPartsRef.current.length} chunks`);
  }

  async function finishReceive(){
    const blob = new Blob(recvPartsRef.current);
    const sha = await computeSHA256(blob);
    if (metaRef.current && metaRef.current.sha && metaRef.current.sha !== sha) {
      alert('Warning: checksum mismatch');
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = metaRef.current?.name || 'received-file';
    a.click();
    URL.revokeObjectURL(url);
    setStatus('file saved');
  }

  return (
    <div style={{ padding: 20, fontFamily: 'system-ui' }}>
      <h2>P2P File Transfer (WebRTC DataChannel)</h2>
      <div>
        <label>Room: <input value={room} onChange={e=>setRoom(e.target.value)} /></label>
        <button onClick={connectSignaling}>Connect</button>
        <span style={{ marginLeft: 12 }}>Peers: {peersCount}</span>
      </div>

      <div style={{ marginTop: 12 }}>
        <label>Role: </label>
        <select value={role} onChange={e=>setRole(e.target.value)}>
          <option value="sender">Sender</option>
          <option value="receiver">Receiver</option>
        </select>
        {role === 'sender' ? (
          <button onClick={setupSender} style={{ marginLeft: 8 }}>Start as Sender</button>
        ) : null}
      </div>

      <div style={{ marginTop: 12 }}>
        <input ref={fileRef} type="file" />
        <button onClick={sendFile}>Send file</button>
      </div>

      <div style={{ marginTop: 12 }}>
        <strong>Status:</strong> {status}
      </div>
    </div>
  );
}
