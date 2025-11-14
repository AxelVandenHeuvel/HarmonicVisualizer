import React from 'react';
import VisualizerCanvas from './components/VisualizerCanvas.jsx';
import Controls from './components/Controls.jsx';
import useAudioAnalyser from './audio/useAudioAnalyser.js';

export default function App() {
  const { levels, controls, status } = useAudioAnalyser();

  return (
    <div className="app-root">
      <VisualizerCanvas levels={levels} />
      <Controls controls={controls} status={status} />
    </div>
  );
}
