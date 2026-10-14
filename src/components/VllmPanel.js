import React, { useState } from 'react';
import Button from './Button';
import { startVllmServers, fetchLogs } from '../api/swarmApi';

/** vLLM servers panel. `servers` is the current layout (port + model per server) — the
 * ports and models shown and probed come from configuration, not from this file. */
export default function VllmPanel({ servers = [] }) {
  const ports = servers.map(s => s.port);
  const models = servers.map(s => (s.model || '').split('/').pop()).filter(Boolean);
  const [vllmStatus, setVllmStatus] = useState('idle');
  const [vllmMsg, setVllmMsg] = useState('');
  const [logTail, setLogTail] = useState(null);

  const handleStart = async () => {
    setVllmStatus('starting');
    setVllmMsg(`Launching ${ports.length} vLLM server${ports.length === 1 ? '' : 's'}...`);
    setLogTail(null);
    try {
      await startVllmServers();
      setVllmStatus('ready');
      setVllmMsg('');
    } catch (e) {
      setVllmStatus('error');
      setVllmMsg(e.message);
      fetchLogs(ports)
        .then(({ logs }) => setLogTail(logs))
        .catch(() => setLogTail([]));
    }
  };

  return (
    <div className="vllm-panel">
      <div className="vllm-panel-title">vLLM INFERENCE SERVERS</div>

      <div className="vllm-mem-preview">
        {ports.length ? `Ports: ${ports.join(' · ')}` : 'No vLLM servers in the current layout'}
        <br />
        <span className="vllm-mem-detail">{models.join(' · ')}</span>
      </div>

      {vllmStatus === 'starting' && (
        <div className="vllm-status-starting">{vllmMsg}</div>
      )}
      {vllmStatus === 'ready' && (
        <div className="vllm-status-ready">
          SERVERS READY — {ports.join(' ')}
        </div>
      )}
      {vllmStatus === 'error' && (
        <>
          <div className="vllm-status-error">{vllmMsg}</div>
          {logTail?.length > 0 && (
            <div className="swarm-config-logs">
              <div className="swarm-config-logs-title">
                Recent logs (agent_logs/*.log)
              </div>
              {logTail.map(({ port, lines }) => (
                <div key={port} className="swarm-config-log-block">
                  <div className="swarm-config-log-port">:{port}.log</div>
                  <pre className="swarm-config-log-pre">
                    {lines.join('\n') || '(empty)'}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <Button
        variant="outline-primary"
        size="md"
        className={`vllm-start-btn${vllmStatus === 'starting' ? ' starting' : ''}${vllmStatus === 'ready' ? ' ready' : ''}`}
        onClick={handleStart}
        disabled={vllmStatus === 'starting' || vllmStatus === 'ready'}
      >
        {vllmStatus === 'starting' ? 'STARTING...'
          : vllmStatus === 'ready' ? 'SERVERS READY'
          : 'START VLLM SERVERS'}
      </Button>
    </div>
  );
}
