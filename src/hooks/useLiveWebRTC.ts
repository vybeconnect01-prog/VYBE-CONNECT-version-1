import { useCallback, useEffect, useRef, useState } from 'react';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export type RtcStatus = 'idle' | 'advertising' | 'connecting' | 'live' | 'fallback';

export function useLiveWebRTC(params: {
  ws: WebSocket | null;
  roomId: string;
  role: 'host' | 'viewer';
  enabled: boolean;
  localStream?: MediaStream | null;
}) {
  const { ws, roomId, role, enabled, localStream } = params;
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [rtcStatus, setRtcStatus] = useState<RtcStatus>('idle');
  const hostPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const viewerPeerRef = useRef<RTCPeerConnection | null>(null);
  const hostPeerIdRef = useRef<string | null>(null);

  const closeAllPeers = useCallback(() => {
    for (const pc of hostPeersRef.current.values()) {
      pc.close();
    }
    hostPeersRef.current.clear();
    if (viewerPeerRef.current) {
      viewerPeerRef.current.close();
      viewerPeerRef.current = null;
    }
    setRemoteStream(null);
  }, []);

  useEffect(() => {
    if (!enabled || !ws) {
      closeAllPeers();
      setRtcStatus('idle');
      return;
    }

    const sendWs = (payload: Record<string, unknown>) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
      }
    };

    const handleHostMessage = async (msg: {
      type?: string;
      fromPeerId?: string;
      payload?: Record<string, unknown>;
    }) => {
      if (!localStream) return;
      if (msg.type === 'rtc:viewer-join' && msg.fromPeerId) {
        const viewerId = msg.fromPeerId;
        hostPeersRef.current.get(viewerId)?.close();
        const pc = new RTCPeerConnection(RTC_CONFIG);
        hostPeersRef.current.set(viewerId, pc);

        localStream.getTracks().forEach((track) => {
          pc.addTrack(track, localStream);
        });

        pc.onicecandidate = (e) => {
          if (e.candidate) {
            sendWs({
              type: 'rtc:ice-candidate',
              roomId,
              toPeerId: viewerId,
              payload: { candidate: e.candidate.toJSON() },
            });
          }
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') {
            setRtcStatus('live');
          } else if (
            pc.connectionState === 'failed' ||
            pc.connectionState === 'closed'
          ) {
            hostPeersRef.current.delete(viewerId);
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendWs({
          type: 'rtc:offer',
          roomId,
          toPeerId: viewerId,
          payload: { sdp: offer },
        });
      } else if (msg.type === 'rtc:answer' && msg.fromPeerId && msg.payload?.sdp) {
        const pc = hostPeersRef.current.get(msg.fromPeerId);
        if (pc) {
          await pc.setRemoteDescription(
            new RTCSessionDescription(msg.payload.sdp as RTCSessionDescriptionInit)
          );
          setRtcStatus('live');
        }
      } else if (
        msg.type === 'rtc:ice-candidate' &&
        msg.fromPeerId &&
        msg.payload?.candidate
      ) {
        const pc = hostPeersRef.current.get(msg.fromPeerId);
        if (pc) {
          await pc.addIceCandidate(
            new RTCIceCandidate(msg.payload.candidate as RTCIceCandidateInit)
          );
        }
      }
    };

    const handleViewerMessage = async (msg: {
      type?: string;
      fromPeerId?: string;
      hostPeerId?: string | null;
      payload?: Record<string, unknown>;
    }) => {
      if (msg.type === 'rtc:welcome' || msg.type === 'rtc:host-ready') {
        if (msg.hostPeerId) {
          hostPeerIdRef.current = msg.hostPeerId;
          setRtcStatus('connecting');
          sendWs({ type: 'rtc:viewer-join', roomId });
        } else {
          setRtcStatus('fallback');
        }
      } else if (msg.type === 'rtc:host-left' || msg.type === 'live:end') {
        if (viewerPeerRef.current) {
          viewerPeerRef.current.close();
          viewerPeerRef.current = null;
        }
        setRemoteStream(null);
        setRtcStatus('fallback');
      } else if (msg.type === 'rtc:offer' && msg.fromPeerId && msg.payload?.sdp) {
        hostPeerIdRef.current = msg.fromPeerId;
        viewerPeerRef.current?.close();
        const pc = new RTCPeerConnection(RTC_CONFIG);
        viewerPeerRef.current = pc;

        const inboundStream = new MediaStream();
        pc.ontrack = (ev) => {
          ev.streams.forEach((s) => {
            s.getTracks().forEach((t) => inboundStream.addTrack(t));
          });
          if (ev.streams.length === 0 && ev.track) {
            inboundStream.addTrack(ev.track);
          }
          setRemoteStream(inboundStream);
          setRtcStatus('live');
        };

        pc.onicecandidate = (e) => {
          if (e.candidate && hostPeerIdRef.current) {
            sendWs({
              type: 'rtc:ice-candidate',
              roomId,
              toPeerId: hostPeerIdRef.current,
              payload: { candidate: e.candidate.toJSON() },
            });
          }
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') {
            setRtcStatus('live');
          } else if (
            pc.connectionState === 'disconnected' ||
            pc.connectionState === 'failed'
          ) {
            setRemoteStream(null);
            setRtcStatus('fallback');
          }
        };

        await pc.setRemoteDescription(
          new RTCSessionDescription(msg.payload.sdp as RTCSessionDescriptionInit)
        );
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendWs({
          type: 'rtc:answer',
          roomId,
          toPeerId: msg.fromPeerId,
          payload: { sdp: answer },
        });
      } else if (msg.type === 'rtc:ice-candidate' && msg.payload?.candidate) {
        if (viewerPeerRef.current) {
          await viewerPeerRef.current.addIceCandidate(
            new RTCIceCandidate(msg.payload.candidate as RTCIceCandidateInit)
          );
        }
      }
    };

    const onMessage = (ev: MessageEvent) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (role === 'host') {
          void handleHostMessage(msg);
        } else {
          void handleViewerMessage(msg);
        }
      } catch {
        // ignore non-RTC events
      }
    };

    ws.addEventListener('message', onMessage);

    if (role === 'host' && localStream) {
      setRtcStatus('advertising');
      sendWs({ type: 'rtc:host-ready', roomId });
    } else if (role === 'viewer') {
      setRtcStatus('connecting');
      sendWs({ type: 'rtc:viewer-join', roomId });
      const fallbackTimer = window.setTimeout(() => {
        setRtcStatus((curr) => (curr === 'connecting' ? 'fallback' : curr));
      }, 2500);
      return () => {
        window.clearTimeout(fallbackTimer);
        ws.removeEventListener('message', onMessage);
        closeAllPeers();
      };
    }

    return () => {
      ws.removeEventListener('message', onMessage);
      closeAllPeers();
    };
  }, [enabled, ws, roomId, role, localStream, closeAllPeers]);

  return { remoteStream, rtcStatus };
}
