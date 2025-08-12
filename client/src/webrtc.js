// Helper that creates RTCPeerConnection with optional iceServers
export function createPeerConnection(onDataChannel, onIceCandidate, iceServers = []) {
  const pc = new RTCPeerConnection({ iceServers });
  pc.onicecandidate = (e) => { if (e.candidate && onIceCandidate) onIceCandidate(e.candidate); };
  pc.ondatachannel = (ev) => { if (onDataChannel) onDataChannel(ev.channel); };
  return pc;
}

export async function computeSHA256(blob) {
  const arrayBuffer = await blob.arrayBuffer();
  // const hash = await crypto.subtle.digest('SHA-256', arrayBuffer);
  // return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2,'0')).join('');
  return "no-hash"
}
