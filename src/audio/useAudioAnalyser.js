import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const defaultLevels = { low: 0, mid: 0, high: 0, overall: 0 };

export default function useAudioAnalyser() {
  const [levels, setLevels] = useState(defaultLevels);
  const [status, setStatus] = useState('no-audio');

  const audioRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const sourceRef = useRef(null);
  const dataArrayRef = useRef(null);
  const bandIndexesRef = useRef({ lowEnd: 0, midEnd: 0 });
  const rafRef = useRef(null);
  const objectUrlRef = useRef(null);

  const ensureAudioElement = useCallback(() => {
    if (audioRef.current) return audioRef.current;
    if (typeof Audio === 'undefined') return null;
    const audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.preload = 'auto';
    audioRef.current = audio;
    return audio;
  }, []);

  const cancelAnalyserLoop = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const analyzeFrequencies = useCallback(() => {
    const analyser = analyserRef.current;
    const dataArray = dataArrayRef.current;
    if (!analyser || !dataArray) return;

    const { lowEnd, midEnd } = bandIndexesRef.current;
    const { length } = dataArray;

    const loop = () => {
      analyser.getByteFrequencyData(dataArray);

      let lowSum = 0;
      let midSum = 0;
      let highSum = 0;

      for (let i = 0; i < length; i += 1) {
        const value = dataArray[i];
        if (i < lowEnd) {
          lowSum += value;
        } else if (i < midEnd) {
          midSum += value;
        } else {
          highSum += value;
        }
      }

      const lowAvg = lowEnd ? lowSum / lowEnd : 0;
      const midCount = midEnd - lowEnd;
      const highCount = length - midEnd;
      const midAvg = midCount ? midSum / midCount : 0;
      const highAvg = highCount ? highSum / highCount : 0;
      const overallAvg = length ? (lowSum + midSum + highSum) / length : 0;

      setLevels((prev) => {
        if (
          prev.low === lowAvg &&
          prev.mid === midAvg &&
          prev.high === highAvg &&
          prev.overall === overallAvg
        ) {
          return prev;
        }
        return {
          low: lowAvg,
          mid: midAvg,
          high: highAvg,
          overall: overallAvg
        };
      });

      rafRef.current = requestAnimationFrame(loop);
    };

    cancelAnalyserLoop();
    rafRef.current = requestAnimationFrame(loop);
  }, [cancelAnalyserLoop]);

  const ensureAudioGraph = useCallback(() => {
    const audio = ensureAudioElement();
    if (!audio) return;

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContextClass();
    }

    if (!analyserRef.current) {
      const analyser = audioCtxRef.current.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.8;
      analyserRef.current = analyser;
      dataArrayRef.current = new Uint8Array(analyser.frequencyBinCount);
      bandIndexesRef.current = {
        lowEnd: Math.max(1, Math.floor(analyser.frequencyBinCount * 0.1)),
        midEnd: Math.max(2, Math.floor(analyser.frequencyBinCount * 0.4))
      };
    }

    if (!sourceRef.current && audioCtxRef.current && audioRef.current) {
      sourceRef.current = audioCtxRef.current.createMediaElementSource(audioRef.current);
      sourceRef.current.connect(analyserRef.current);
      analyserRef.current.connect(audioCtxRef.current.destination);
    }
  }, [ensureAudioElement]);

  const loadFile = useCallback(
    (file) => {
      if (!file) return;
      const audio = ensureAudioElement();
      if (!audio) return;

      cancelAnalyserLoop();

      audio.pause();
      audio.currentTime = 0;

      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }

      const nextUrl = URL.createObjectURL(file);
      objectUrlRef.current = nextUrl;
      audio.src = nextUrl;
      audio.load();

      ensureAudioGraph();
      setStatus('ready');
    },
    [cancelAnalyserLoop, ensureAudioElement, ensureAudioGraph]
  );

  const play = useCallback(async () => {
    const audio = ensureAudioElement();
    if (!audio || !audio.src) return;

    ensureAudioGraph();

    if (audioCtxRef.current?.state === 'suspended') {
      await audioCtxRef.current.resume();
    }

    try {
      await audio.play();
      setStatus('playing');
      analyzeFrequencies();
    } catch (error) {
      console.error('Unable to start playback', error);
    }
  }, [analyzeFrequencies, ensureAudioElement, ensureAudioGraph]);

  const pause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    cancelAnalyserLoop();
    setStatus('paused');
  }, [cancelAnalyserLoop]);

  const stop = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    cancelAnalyserLoop();
    setStatus(audio.src ? 'stopped' : 'no-audio');
  }, [cancelAnalyserLoop]);

  useEffect(() => {
    const audio = ensureAudioElement();
    if (!audio) return undefined;

    const handleEnded = () => {
      cancelAnalyserLoop();
      audio.currentTime = 0;
      setStatus('stopped');
    };

    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('ended', handleEnded);
      audio.pause();
      audio.src = '';
      audio.load();
      cancelAnalyserLoop();
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      if (sourceRef.current) {
        sourceRef.current.disconnect();
        sourceRef.current = null;
      }
      if (analyserRef.current) {
        analyserRef.current.disconnect();
        analyserRef.current = null;
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, [cancelAnalyserLoop, ensureAudioElement]);

  const controls = useMemo(
    () => ({
      loadFile,
      play,
      pause,
      stop
    }),
    [loadFile, pause, play, stop]
  );

  return { levels, controls, status };
}
