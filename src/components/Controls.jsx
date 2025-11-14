import React from 'react';

export default function Controls({ controls, status }) {
  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (file) {
      controls.loadFile(file);
    }
    event.target.value = '';
  };

  const handlePlayPause = () => {
    if (status === 'playing') {
      controls.pause();
    } else {
      controls.play();
    }
  };

  const handleStop = () => {
    controls.stop();
  };

  const playLabel = status === 'playing' ? 'Pause' : 'Play';

  return (
    <div className="controls-panel">
      <label className="file-input-label">
        <span>Upload Audio</span>
        <input type="file" accept="audio/*" onChange={handleFileChange} />
      </label>

      <div className="controls-row">
        <button type="button" onClick={handlePlayPause}>
          {playLabel}
        </button>
        <button type="button" onClick={handleStop}>
          Stop
        </button>
      </div>

      <p className="status-text">Status: {status}</p>
    </div>
  );
}
