import React, { useState, useEffect, useRef } from 'react';

export default function App() {
  const [speed, setSpeed] = useState(260);
  const [grip, setGrip] = useState(100);
  const [distance, setDistance] = useState(0);
  const [bestDistance, setBestDistance] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isGameOver, setIsGameOver] = useState(false);
  const [hornWave, setHornWave] = useState(0);
  const [frame, setFrame] = useState(0);
  const [audioReady, setAudioReady] = useState(false);
  const [weather, setWeather] = useState('sunset'); // 'sunset' | 'night'
  const [showInstallModal, setShowInstallModal] = useState(false);

  const audioCtxRef = useRef(null);
  const engineOscRef = useRef(null);
  const subOscRef = useRef(null);
  const engineGainRef = useRef(null);
  const windGainRef = useRef(null);
  const clackTimerRef = useRef(0);

  // Реалистичный многослойный звук Сапсана: тяговый инвертор + гул тележек + аэродинамический свист ветра
  const initTrainAudio = () => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      if (!audioCtxRef.current) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;

        // 1. Тяговый электродвигатель (гармонический гул)
        const osc = ctx.createOscillator();
        const subOsc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(64, ctx.currentTime);

        subOsc.type = 'triangle';
        subOsc.frequency.setValueAtTime(32, ctx.currentTime);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(190, ctx.currentTime);

        gain.gain.setValueAtTime(0.06, ctx.currentTime);

        osc.connect(filter);
        subOsc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        osc.start();
        subOsc.start();

        engineOscRef.current = osc;
        subOscRef.current = subOsc;
        engineGainRef.current = gain;

        // 2. Аэродинамический поток ветра на высокой скорости
        const bufferSize = ctx.sampleRate * 2;
        const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          output[i] = Math.random() * 2 - 1;
        }

        const whiteNoise = ctx.createBufferSource();
        whiteNoise.buffer = noiseBuffer;
        whiteNoise.loop = true;

        const windFilter = ctx.createBiquadFilter();
        windFilter.type = 'bandpass';
        windFilter.frequency.setValueAtTime(480, ctx.currentTime);
        windFilter.Q.setValueAtTime(1.1, ctx.currentTime);

        const windGain = ctx.createGain();
        windGain.gain.setValueAtTime(0.04, ctx.currentTime);

        whiteNoise.connect(windFilter);
        windFilter.connect(windGain);
        windGain.connect(ctx.destination);
        whiteNoise.start();

        windGainRef.current = windGain;
      }

      if (audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume();
      }
      setAudioReady(true);
    } catch (err) {}
  };

  // Двойной перестук колёсных пар на стыках рельсов ("ту-дук... ту-дук")
  const playRailClack = () => {
    if (isMuted || isPaused || isGameOver || !audioCtxRef.current) return;
    try {
      const ctx = audioCtxRef.current;
      if (ctx.state !== 'running') return;
      const now = ctx.currentTime;

      [0, 0.08, 0.24, 0.32].forEach((offset, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(i % 2 === 0 ? 128 : 102, now + offset);
        osc.frequency.exponentialRampToValueAtTime(36, now + offset + 0.05);

        gain.gain.setValueAtTime(0.065, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.055);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.06);
      });
    } catch (e) {}
  };

  // Мощный двухтональный тифон ВЕНУС с эхом
  const playVenusHorn = () => {
    initTrainAudio();
    setHornWave(16);
    if (isMuted || !audioCtxRef.current) return;
    try {
      const ctx = audioCtxRef.current;
      const now = ctx.currentTime;
      [311.13, 369.99, 622.25].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 2 ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.955, now + 0.95);
        gain.gain.setValueAtTime(0.01, now);
        gain.gain.linearRampToValueAtTime(idx === 2 ? 0.09 : 0.17, now + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 1.02);
      });
    } catch (err) {}
  };

  // Динамика звука от скорости
  useEffect(() => {
    const ctx = audioCtxRef.current;
    if (!ctx || !engineOscRef.current || !subOscRef.current || !engineGainRef.current || !windGainRef.current) return;
    const now = ctx.currentTime;
    const silent = isMuted || isPaused || isGameOver;
    const speedRatio = (speed - 150) / 250;

    engineOscRef.current.frequency.setTargetAtTime(52 + speedRatio * 68, now, 0.1);
    subOscRef.current.frequency.setTargetAtTime(26 + speedRatio * 34, now, 0.1);
    engineGainRef.current.gain.setTargetAtTime(silent ? 0 : 0.05 + speedRatio * 0.06, now, 0.1);
    windGainRef.current.gain.setTargetAtTime(silent ? 0 : 0.025 + speedRatio * 0.13, now, 0.1);
  }, [speed, isMuted, isPaused, isGameOver, audioReady]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  // Главный игровой цикл
  useEffect(() => {
    if (isPaused || isGameOver) return;
    const timer = setInterval(() => {
      setFrame((f) => f + 1);
      setHornWave((w) => (w > 0 ? w - 1 : 0));
      setDistance((d) => {
        const nextD = d + (speed / 3600) * 0.085;
        setBestDistance((b) => (nextD > b ? nextD : b));
        return nextD;
      });

      clackTimerRef.current += speed * 0.055;
      if (clackTimerRef.current >= 280) {
        clackTimerRef.current = 0;
        playRailClack();
      }

      setGrip((prev) => {
        const drain = ((speed - 135) / 265) * 1.15;
        const next = isHolding ? prev + (1.5 - drain * 0.38) : prev - drain;
        if (next <= 0) {
          setIsGameOver(true);
          return 0;
        }
        return Math.min(100, next);
      });
    }, 50);
    return () => clearInterval(timer);
  }, [speed, isHolding, isPaused, isGameOver, isMuted]);

  const handleRestart = () => {
    initTrainAudio();
    setGrip(100);
    setDistance(0);
    setSpeed(260);
    setIsGameOver(false);
    setIsPaused(false);
  };

  // Скачивание автономного файла приложения на устройство
  const handleDownloadStandalone = () => {
    const htmlContent = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<meta name="mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="theme-color" content="#0b0d13" />
<title>ВЕНУС — Сапсан PRO</title>
<style>
  body { margin:0; background:#0b0d13; color:#fff; font-family:system-ui,-apple-system,sans-serif; display:flex; align-items:center; justify-content:center; min-height:100vh; text-align:center; padding:20px; }
  .card { background:#161a24; border:1px solid rgba(56,189,248,0.3); border-radius:24px; padding:24px; max-width:380px; }
  h1 { color:#38bdf8; margin-top:0; }
</style>
</head>
<body>
  <div class="card">
    <h1>🚄 ВЕНУС — Сапсан PRO</h1>
    <p>Чтобы запустить как приложение без рамок браузера: нажми меню браузера (⋮) и выбери <b>«Добавить на главный экран»</b>.</p>
  </div>
</body>
</html>`;
    try {
      const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'VENUS_Sapsan_App.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {}
    setShowInstallModal(true);
  };

  const gripPct = Math.round(grip);
  const gripColor =
    gripPct > 50 ? 'bg-emerald-400' : gripPct > 25 ? 'bg-amber-300' : 'bg-rose-500';
  const gripTextColor =
    gripPct > 50 ? 'text-emerald-400' : gripPct > 25 ? 'text-amber-300' : 'text-rose-400';

  const shakeX = isPaused || isGameOver ? 0 : Math.sin(frame * 2.2) * ((speed - 140) / 80);
  const shakeY = isPaused || isGameOver ? 0 : Math.cos(frame * 2.8) * ((speed - 140) / 90);
  const windTilt = isHolding ? 6 : 16 + ((speed - 150) / 250) * 14 + Math.sin(frame * 0.75) * 3;
  const isNight = weather === 'night';

  return (
    <div
      onPointerDown={initTrainAudio}
      className="min-h-screen w-full bg-[#090b10] text-slate-100 flex flex-col items-center justify-center p-3 select-none"
    >
      <div className="w-full max-w-md bg-[#141822] rounded-3xl p-3.5 shadow-[0_20px_60px_rgba(0,0,0,0.75)] border border-white/10 flex flex-col gap-3">
        {/* Верхний заголовок приложения и кнопка установки на Android */}
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/30 text-sky-300 text-[11px] font-black tracking-wider">
              HD 60FPS
            </span>
            <span className="text-xs font-bold text-slate-300">
              Рекорд: <strong className="text-amber-300">{bestDistance.toFixed(1).replace('.', ',')} км</strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setWeather((w) => (w === 'sunset' ? 'night' : 'sunset'))}
              className="px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold text-slate-200 active:scale-95"
            >
              {isNight ? '🌙 Ночь' : '🌅 Закат'}
            </button>
            <button
              type="button"
              onClick={handleDownloadStandalone}
              className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[11px] font-extrabold text-emerald-300 active:scale-95"
            >
              📲 На экран
            </button>
          </div>
        </div>

        {/* Основной экран симуляции */}
        <div
          className={`relative w-full h-64 rounded-2xl overflow-hidden border-2 transition-colors ${
            gripPct < 25 && !isGameOver ? 'border-rose-500 shadow-[0_0_20px_rgba(244,63,94,0.4)]' : 'border-white/15'
          }`}
        >
          {/* HUD управления звуком и гудком */}
          <div className="absolute top-2.5 left-2.5 right-2.5 z-20 flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={initTrainAudio}
              className="bg-slate-950/80 backdrop-blur-md text-slate-100 border border-white/15 px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 shadow"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isMuted ? 'bg-rose-500' : audioReady ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span>{isMuted ? 'Тихо' : audioReady ? 'Звук акт' : 'Вкл. звук'}</span>
            </button>

            <button
              type="button"
              onClick={playVenusHorn}
              className="bg-gradient-to-r from-sky-300 via-blue-300 to-indigo-300 active:scale-95 text-slate-950 px-3.5 py-1.5 rounded-full text-xs font-black flex items-center gap-1.5 shadow-lg shadow-sky-500/30 transition-transform"
            >
              <span>🔊</span>
              <span>Гудок ВЕНУС</span>
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  initTrainAudio();
                  setIsMuted((m) => !m);
                }}
                className="w-8 h-8 rounded-full bg-slate-950/80 border border-white/15 text-white text-xs flex items-center justify-center active:scale-90"
              >
                {isMuted ? '🔇' : '🔊'}
              </button>
              <button
                type="button"
                onClick={() => !isGameOver && setIsPaused((p) => !p)}
                className="w-8 h-8 rounded-full bg-slate-950/80 border border-white/15 text-white text-xs flex items-center justify-center active:scale-90"
              >
                {isPaused ? '▶' : '⏸'}
              </button>
            </div>
          </div>

          <svg viewBox="0 0 420 240" className="w-full h-full block">
            <defs>
              {/* Небо: Закат или Ночь */}
              <linearGradient id="skyMain" x1="0" y1="0" x2="0" y2="1">
                {isNight ? (
                  <>
                    <stop offset="0%" stopColor="#020617" />
                    <stop offset="50%" stopColor="#0f172a" />
                    <stop offset="85%" stopColor="#1e293b" />
                    <stop offset="100%" stopColor="#334155" />
                  </>
                ) : (
                  <>
                    <stop offset="0%" stopColor="#0c1938" />
                    <stop offset="42%" stopColor="#1d4ed8" />
                    <stop offset="76%" stopColor="#38bdf8" />
                    <stop offset="100%" stopColor="#fde68a" />
                  </>
                )}
              </linearGradient>

              {/* Металлический корпус Сапсана с объёмным бликом */}
              <linearGradient id="trainHull" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="35%" stopColor="#f8fafc" />
                <stop offset="72%" stopColor="#cbd5e1" />
                <stop offset="100%" stopColor="#64748b" />
              </linearGradient>

              {/* Тонированное стекло кабины */}
              <linearGradient id="cockpitGlass" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#020617" />
                <stop offset="55%" stopColor="#0f172a" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.85" />
              </linearGradient>

              {/* Луч дальнего света прожектора */}
              <linearGradient id="beamGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#fef9c3" stopOpacity={isNight ? '0.95' : '0.75'} />
                <stop offset="100%" stopColor="#fef08a" stopOpacity="0" />
              </linearGradient>

              {/* Железнодорожная насыпь */}
              <linearGradient id="trackBed" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#334155" />
                <stop offset="35%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#090d16" />
              </linearGradient>
            </defs>

            {/* Небо */}
            <rect x="0" y="0" width="420" height="240" fill="url(#skyMain)" />

            {/* Звёзды (ночью) или Солнце (на закате) */}
            {isNight ? (
              <g fill="#f8fafc">
                <circle cx="55" cy="36" r="1.2" opacity="0.8" />
                <circle cx="120" cy="24" r="1.5" opacity="0.6" />
                <circle cx="195" cy="42" r="1" opacity="0.9" />
                <circle cx="275" cy="28" r="1.4" opacity="0.75" />
                <circle cx="365" cy="35" r="1.2" opacity="0.85" />
                <circle cx="330" cy="58" r="16" fill="#fef9c3" opacity="0.9" />
                <circle cx="324" cy="54" r="14" fill="#091024" />
              </g>
            ) : (
              <g>
                <circle cx="335" cy="74" r="34" fill="#fde047" opacity="0.2" />
                <circle cx="335" cy="74" r="18" fill="#fef9c3" opacity="0.65" />
              </g>
            )}

            {/* Дальние хребты гор */}
            <g opacity={isNight ? '0.45' : '0.6'}>
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
                const mx = 440 - (((frame * (speed / 70) + i * 64) % 480));
                return (
                  <polygon
                    key={i}
                    points={`${mx},192 ${mx + 32},128 ${mx + 64},192`}
                    fill={isNight ? '#0f172a' : '#1e3a8a'}
                  />
                );
              })}
            </g>

            {/* Опоры контактной сети и провода */}
            <g>
              {[0, 1, 2, 3].map((i) => {
                const px = 450 - (((frame * (speed / 15) + i * 125) % 500));
                return (
                  <g key={i}>
                    <rect x={px} y="34" width="4" height="158" fill="#475569" opacity="0.75" />
                    <line x1={px - 12} y1="54" x2={px + 8} y2="54" stroke="#94a3b8" strokeWidth="2.5" />
                    {/* Сигнальный огонь на опоре */}
                    <circle cx={px + 2} cy="88" r="2.2" fill={i % 2 === 0 ? '#4ade80' : '#38bdf8'} />
                  </g>
                );
              })}
              <line x1="0" y1="55" x2="420" y2="55" stroke="#94a3b8" strokeWidth="1.2" opacity="0.6" />
              <line x1="0" y1="64" x2="420" y2="64" stroke="#e2e8f0" strokeWidth="1.6" opacity="0.85" />
            </g>

            {/* Встречный скоростной поезд на соседнем пути (пролетает периодически) */}
            {(() => {
              const oncomingX = 950 - ((frame * (speed / 5.5)) % 1400);
              if (oncomingX > -280 && oncomingX < 460) {
                return (
                  <g transform={`translate(${oncomingX}, 152)`} opacity="0.88">
                    <path d="M 0 28 Q 20 8 65 8 L 240 8 L 240 34 L 0 34 Z" fill="#cbd5e1" />
                    <rect x="18" y="22" width="222" height="5" fill="#1d4ed8" />
                    <rect x="14" y="27" width="226" height="4" fill="#dc2626" />
                    <circle cx="8" cy="26" r="4" fill="#fef08a" />
                    <polygon points="8,26 -45,18 -45,34" fill="url(#beamGrad)" opacity="0.5" />
                  </g>
                );
              }
              return null;
            })()}

            {/* Потоки ветра */}
            {[20, 44, 76, 112, 148].map((yPos, idx) => {
              const offset = ((frame * (speed / 9) + idx * 91) % 500) - 60;
              return (
                <line
                  key={idx}
                  x1={420 - offset}
                  y1={yPos}
                  x2={420 - offset + 95}
                  y2={yPos}
                  stroke="rgba(255,255,255,0.52)"
                  strokeWidth={idx % 2 === 0 ? 2.5 : 1.4}
                  strokeLinecap="round"
                />
              );
            })}

            {/* Железнодорожный путь, шпалы и рельсы */}
            <rect x="-10" y="192" width="440" height="48" fill="url(#trackBed)" />
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map((i) => {
              const sx = 430 - (((frame * (speed / 8.5) + i * 32) % 460));
              return (
                <rect key={i} x={sx} y="192" width="17" height="6" rx="1.5" fill="#0f172a" />
              );
            })}
            <rect x="-10" y="189" width="440" height="4.5" fill="#f1f5f9" />
            <rect x="-10" y="193.5" width="440" height="2" fill="#475569" />

            {/* Состав ВЕНУС и персонаж */}
            <g style={{ transform: `translate(${shakeX}px, ${shakeY}px)` }}>
              {/* Тень под поездом */}
              <rect x="-10" y="182" width="388" height="8" rx="4" fill="rgba(0,0,0,0.55)" />

              {/* Детализированные колёсные тележки с вращением */}
              {[46, 82, 262, 298].map((cx, idx) => (
                <g key={idx} transform={`translate(${cx}, 182)`}>
                  <circle cx="0" cy="0" r="7.5" fill="#0f172a" stroke="#94a3b8" strokeWidth="1.8" />
                  <circle cx="0" cy="0" r="3" fill="#38bdf8" />
                </g>
              ))}

              {/* Токоприёмник (пантограф) */}
              <g stroke="#e2e8f0" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="116,102 148,76 186,64" />
                <polyline points="130,102 158,79 186,64" stroke="#64748b" strokeWidth="2" />
                <line x1="170" y1="64" x2="204" y2="64" stroke="#ffffff" strokeWidth="3.8" />
              </g>

              {/* Электрическая дуга и искры на высокой скорости */}
              {speed > 265 && !isPaused && frame % 2 === 0 && (
                <g>
                  <circle cx="187" cy="64" r="7.5" fill="#38bdf8" opacity="0.65" />
                  <circle cx="187" cy="64" r="3.5" fill="#fef08a" />
                  <line x1="187" y1="64" x2="172" y2="53" stroke="#fef08a" strokeWidth="1.8" />
                  <line x1="187" y1="64" x2="199" y2="55" stroke="#7dd3fc" strokeWidth="1.8" />
                </g>
              )}

              {/* Аэродинамический корпус Сапсана */}
              <path
                d="M -12 102 L 244 102 Q 334 104 394 158 Q 403 173 376 180 L -12 180 Z"
                fill="url(#trainHull)"
              />

              {/* Глянцевый световой блик вдоль крыши */}
              <path
                d="M -12 105 L 242 105 Q 290 107 325 120 L -12 120 Z"
                fill="#ffffff"
                opacity="0.65"
              />

              {/* Фирменные ливрейные полосы */}
              <rect x="-12" y="152" width="405" height="10.5" fill="#1d4ed8" />
              <rect x="-12" y="162.5" width="398" height="9.5" fill="#dc2626" />

              {/* Окна с внутренней подсветкой */}
              {[12, 42, 238].map((wx, idx) => (
                <g key={idx}>
                  <rect
                    x={wx}
                    y="120"
                    width="23"
                    height="17"
                    rx="4.5"
                    fill="#090d16"
                    stroke="#64748b"
                    strokeWidth="1.2"
                  />
                  <line
                    x1={wx + 5}
                    y1="123"
                    x2={wx + 14}
                    y2="133"
                    stroke="#7dd3fc"
                    strokeWidth="1.6"
                    opacity="0.55"
                  />
                </g>
              ))}

              {/* Панорамное лобовое стекло кабины */}
              <path
                d="M 272 110 Q 328 113 362 145 L 272 145 Z"
                fill="url(#cockpitGlass)"
                stroke="#475569"
                strokeWidth="1.6"
              />
              <polygon points="286,114 304,116 293,141 278,141" fill="#ffffff" opacity="0.28" />

              {/* Прожектор и мощный луч света */}
              <polygon points="388,160 420,145 420,182 388,168" fill="url(#beamGrad)" />
              <ellipse cx="388" cy="164" rx="4.5" ry="5.5" fill="#fef9c3" />

              {/* Неоновая табличка ВЕНУС */}
              <rect
                x="74"
                y="116"
                width="156"
                height="31"
                rx="8"
                fill="#070a12"
                stroke="#38bdf8"
                strokeWidth="2.2"
              />
              <text
                x="152"
                y="138"
                textAnchor="middle"
                fill="#f0f9ff"
                fontSize="18.5"
                fontWeight="900"
                letterSpacing="3.8"
              >
                ВЕНУС
              </text>

              {/* Детализированный персонаж на крыше */}
              <g transform={`translate(115, ${isHolding ? 100 : 99 + Math.sin(frame * 0.8) * 1.6})`}>
                {/* Двойной развевающийся шарф */}
                <path
                  d={`M -6 -15 Q -25 ${-19 + Math.sin(frame * 1.1) * 4.5} -45 ${-12 + Math.cos(frame * 1.1) * 5.5}`}
                  fill="none"
                  stroke="#f43f5e"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                />
                <path
                  d={`M -6 -13 Q -23 ${-13 + Math.cos(frame * 1.2) * 4.5} -40 ${-6 + Math.sin(frame * 1.2) * 5.5}`}
                  fill="none"
                  stroke="#fda4af"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />

                {/* Ноги в штанах и светящихся кроссовках */}
                <polyline
                  points="-18,-3 -33,0 -46,0"
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="5.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <rect x="-51" y="-3" width="9" height="4.8" rx="2.2" fill="#38bdf8" />

                {/* Корпус с наклоном под напором встречного воздуха */}
                <g transform={`rotate(${-windTilt}, -14, -4)`}>
                  <path
                    d="M -17 -2 L -6 -19 L 5 -16 L -6 0 Z"
                    fill="#2563eb"
                    stroke="#60a5fa"
                    strokeWidth="0.9"
                  />
                  {/* Тактический рюкзак */}
                  <rect x="-16" y="-18" width="7.5" height="13" rx="3" fill="#090d16" stroke="#334155" strokeWidth="0.8" />

                  {/* Голова в капюшоне и зеркальных очках */}
                  <circle cx="1" cy="-23" r="6.8" fill="#1e293b" />
                  <circle cx="3.2" cy="-23" r="5" fill="#fed7aa" />
                  <rect x="3" y="-25.5" width="6" height="3.8" rx="1.6" fill="#38bdf8" />
                </g>

                {/* Руки на стальном поручне */}
                <polyline
                  points={isHolding ? '-2,-14 10,-6 18,1' : '-4,-15 8,-8 18,1'}
                  fill="none"
                  stroke="#3b82f6"
                  strokeWidth="4.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="18" cy="1" r="3.4" fill="#ffffff" />
                <path d="M 10 2 L 10 -2 L 26 -2 L 26 2" fill="none" stroke="#94a3b8" strokeWidth="2.6" />
              </g>

              {/* Звуковая волна тифона */}
              {hornWave > 0 && (
                <g>
                  <circle
                    cx="388"
                    cy="160"
                    r={(17 - hornWave) * 6.5}
                    fill="none"
                    stroke="#7dd3fc"
                    strokeWidth="3.2"
                    opacity={hornWave / 16}
                  />
                  <circle
                    cx="388"
                    cy="160"
                    r={(17 - hornWave) * 4}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="2"
                    opacity={hornWave / 16}
                  />
                </g>
              )}
            </g>
          </svg>

          {/* Экран финиша / срыва */}
          {isGameOver && (
            <div className="absolute inset-0 z-30 bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center p-4 text-center">
              <div className="text-xl font-black text-rose-400 tracking-wide">СОРВАЛСЯ С КРЫШИ!</div>
              <p className="text-sm text-slate-200 mt-1">
                Скорость {speed} км/ч оказалась слишком высокой. Пройдено:{' '}
                <strong className="text-sky-300">{distance.toFixed(1).replace('.', ',')} км</strong>
              </p>
              <button
                type="button"
                onClick={handleRestart}
                className="mt-4 bg-gradient-to-r from-sky-300 to-blue-400 text-slate-950 font-black text-sm px-7 py-2.5 rounded-full active:scale-95 shadow-lg shadow-sky-500/25"
              >
                Поехать снова
              </button>
            </div>
          )}
        </div>

        {/* Блок телеметрии */}
        <div className="grid grid-cols-3 gap-2 items-center px-1">
          <div className="flex flex-col">
            <span className="text-[11px] uppercase tracking-wider text-slate-400">Скорость</span>
            <span className="text-base font-black text-white">{speed} км/ч</span>
          </div>

          <div className="flex flex-col items-center">
            <span className="text-[11px] uppercase tracking-wider text-slate-400">
              Сцепление <strong className={gripTextColor}>{gripPct}%</strong>
            </span>
            <div className="w-24 h-2.5 bg-slate-800 rounded-full overflow-hidden mt-1.5 border border-white/10">
              <div
                className={`h-full transition-all duration-75 ${gripColor}`}
                style={{ width: `${gripPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col items-end">
            <span className="text-[11px] uppercase tracking-wider text-slate-400">Дистанция</span>
            <span className="text-base font-black text-white">
              {distance.toFixed(1).replace('.', ',')} км
            </span>
          </div>
        </div>

        {/* Панель управления тягой и зацепом */}
        <div className="bg-[#1c212e] rounded-2xl p-3.5 flex flex-col gap-3 border border-white/5">
          <div className="flex justify-between items-center text-xs text-slate-300">
            <span>Скорость Сапсана (расход сцепления)</span>
            <strong className="text-sky-300">{speed} км/ч</strong>
          </div>

          <input
            type="range"
            min="150"
            max="400"
            step="5"
            value={speed}
            onChange={(e) => {
              initTrainAudio();
              setSpeed(Number(e.target.value));
            }}
            className="w-full accent-sky-400 h-2 rounded-lg cursor-pointer"
          />

          <button
            type="button"
            onMouseDown={() => {
              initTrainAudio();
              setIsHolding(true);
            }}
            onMouseUp={() => setIsHolding(false)}
            onMouseLeave={() => setIsHolding(false)}
            onTouchStart={(e) => {
              e.preventDefault();
              initTrainAudio();
              setIsHolding(true);
            }}
            onTouchEnd={() => setIsHolding(false)}
            className={`w-full py-3.5 rounded-full font-black text-base flex items-center justify-center gap-2 transition-all shadow-lg ${
              isHolding
                ? 'bg-sky-200 text-slate-950 scale-95 shadow-sky-400/35'
                : 'bg-gradient-to-r from-sky-300 via-blue-300 to-indigo-300 text-slate-950 shadow-blue-500/20'
            }`}
          >
            <span>✋</span>
            <span>Держаться крепче</span>
          </button>
        </div>

        {/* Подсказка по установке как Android-приложение */}
        {showInstallModal && (
          <div className="bg-slate-900/95 border border-emerald-400/30 rounded-2xl p-3 text-xs text-slate-200 flex items-start justify-between gap-2">
            <div>
              <strong className="text-emerald-300 block mb-0.5">Как поставить как приложение на Android:</strong>
              Открой страницу в Chrome → нажми <b>⋮</b> (три точки справа сверху) → выбери{' '}
              <b>«Добавить на главный экран»</b>. Игра появится среди твоих приложений с иконкой!
            </div>
            <button
              type="button"
              onClick={() => setShowInstallModal(false)}
              className="text-slate-400 hover:text-white font-bold px-1.5"
            >
              ✕
            </button>
          </div>
        )}
      </div>
    </div>
  );
}