import React, { useEffect, useRef } from 'react';
import {
  createScene,
  updateScene,
  handleResize,
  disposeScene
} from '../visualization/threeScene.js';

export default function VisualizerCanvas({ levels }) {
  const containerRef = useRef(null);
  const ctxRef = useRef(null);
  const frameRef = useRef(null);
  const levelsRef = useRef(levels);

  useEffect(() => {
    levelsRef.current = levels;
  }, [levels]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const ctx = createScene(container);
    ctxRef.current = ctx;

    let lastTime = performance.now();

    const animate = (time) => {
      if (!ctxRef.current) return;
      const delta = (time - lastTime) / 1000;
      lastTime = time;
      updateScene(ctxRef.current, levelsRef.current, delta);
      ctxRef.current.renderer.render(ctxRef.current.scene, ctxRef.current.camera);
      frameRef.current = requestAnimationFrame(animate);
    };

    frameRef.current = requestAnimationFrame(animate);

    const onResize = () => {
      if (!ctxRef.current) return;
      const { clientWidth, clientHeight } = container;
      handleResize(ctxRef.current, clientWidth, clientHeight);
    };

    window.addEventListener('resize', onResize);
    onResize();

    return () => {
      if (frameRef.current) {
        cancelAnimationFrame(frameRef.current);
      }
      window.removeEventListener('resize', onResize);
      disposeScene(ctxRef.current);
      ctxRef.current = null;
    };
  }, []);

  return <div ref={containerRef} className="visualizer-container" />;
}
