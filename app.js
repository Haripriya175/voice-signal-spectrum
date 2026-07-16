import { computeWelchSpectrum, extractTimeDomainStats, extractSpectralStats } from './dsp.js';

// Global Audio Context & States
let audioCtx = null;
let audioBuffer = null;
let audioSourceNode = null;
let analyserNode = null; // for real-time visualizer during playback / recording

// Playback State
let isPlaying = false;
let startTime = 0; // time window started
let pausedAt = 0;  // accumulated paused time
let playTimeout = null;
let animationFrameId = null;

// Recording State
let mediaRecorder = null;
let recordedChunks = [];
let recordInterval = null;
let recordStartTime = 0;
let isRecording = false;

// DSP Results
let dspData = {
    signal: null,
    sampleRate: 0,
    duration: 0,
    channels: 1,
    bitDepth: '16-bit (est.)',
    welchSpectrum: null,
    timeStats: {},
    spectralStats: {}
};

// UI Toggles
let currentFftScale = 'linear'; // 'linear' or 'log'
let currentFftRange = 8000;    // 8000 Hz or 20000 Hz limit

// Elements
const el = {
    // Buttons
    btnRecord: document.getElementById('btn-record'),
    btnUpload: document.getElementById('btn-upload'),
    fileInput: document.getElementById('file-input'),
    dragZone: document.getElementById('drag-zone'),

    // Recording HUD
    recorderOverlay: document.getElementById('recorder-overlay'),
    recTimer: document.getElementById('rec-timer'),
    recWaveCanvas: document.getElementById('rec-wave-canvas'),

    // Dashboard & Details
    dashboard: document.getElementById('dashboard'),
    fileNameLabel: document.getElementById('file-name-label'),
    btnPlay: document.getElementById('btn-play'),
    playIcon: document.getElementById('play-icon'),
    pauseIcon: document.getElementById('pause-icon'),
    timeCurrent: document.getElementById('time-current'),
    timeTotal: document.getElementById('time-total'),
    timeline: document.getElementById('timeline'),

    // Inputs HTML nodes
    valSignalType: document.getElementById('val-signal-type'),
    valSamplingFreq: document.getElementById('val-sampling-freq'),
    valDuration: document.getElementById('val-duration'),
    valBitDepth: document.getElementById('val-bit-depth'),
    valChannels: document.getElementById('val-channels'),

    // Outputs HTML nodes
    valPeakFreq: document.getElementById('val-peak-freq'),
    valBandwidth: document.getElementById('val-bandwidth'),
    valCentroid: document.getElementById('val-centroid'),
    valRms: document.getElementById('val-rms'),
    valMaxAmp: document.getElementById('val-max-amp'),
    valMinAmp: document.getElementById('val-min-amp'),
    valZcr: document.getElementById('val-zcr'),
    valEnergy: document.getElementById('val-energy'),
    valSnr: document.getElementById('val-snr'),

    // Canvases
    canvasWaveform: document.getElementById('canvas-waveform'),
    canvasFft: document.getElementById('canvas-fft'),
    canvasBandwidth: document.getElementById('canvas-bandwidth'),

    // Chart options
    toggleFftScale: document.getElementById('toggle-fft-scale'),
    toggleFftRange: document.getElementById('toggle-fft-range'),

    // Tooltips
    tooltipWave: document.getElementById('tooltip-wave'),
    tooltipFft: document.getElementById('tooltip-fft'),
    tooltipBw: document.getElementById('tooltip-bw'),

    // Readout elements in headers
    waveReadout: document.getElementById('wave-readout'),
    fftReadout: document.getElementById('fft-readout'),
    bwReadout: document.getElementById('bw-readout')
};

// Canvas Contexts
const ctx = {
    wave: el.canvasWaveform.getContext('2d'),
    fft: el.canvasFft.getContext('2d'),
    bw: el.canvasBandwidth.getContext('2d'),
    rec: el.recWaveCanvas.getContext('2d')
};

// Initialize Application
async function init() {
    setupEventListeners();
    resizeCanvases();
    window.addEventListener('resize', () => {
        resizeCanvases();
        if (dspData.signal) {
            renderAllCharts();
        }
    });

    // Auto-load synthetic demo speech file
    try {
        const response = await fetch('./speech_sample.wav');
        if (response.ok) {
            const arrayBuffer = await response.arrayBuffer();
            await processAudioArrayBuffer(arrayBuffer, 'speech_sample.wav');
        }
    } catch (e) {
        console.warn('Demo sample auto-load failed, waiting for user actions.', e);
    }
}

function setupEventListeners() {
    // Record Button
    el.btnRecord.addEventListener('click', toggleRecording);

    // Upload Action Trigger
    el.btnUpload.addEventListener('click', () => el.fileInput.click());
    el.fileInput.addEventListener('change', handleFileSelect);

    // Drag and Drop
    el.dragZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        el.dragZone.classList.add('dragover');
    });
    el.dragZone.addEventListener('dragleave', () => {
        el.dragZone.classList.remove('dragover');
    });
    el.dragZone.addEventListener('drop', (e) => {
        e.preventDefault();
        el.dragZone.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) {
            processAudioFile(e.dataTransfer.files[0]);
        }
    });

    // Custom Drag-Zone click handles input
    el.dragZone.addEventListener('click', () => el.fileInput.click());

    // Playback
    el.btnPlay.addEventListener('click', togglePlayback);

    // Seeking Timeline
    el.timeline.addEventListener('input', handleTimelineSeek);

    // Toggles for charts
    el.toggleFftScale.addEventListener('click', () => {
        currentFftScale = currentFftScale === 'linear' ? 'log' : 'linear';
        el.toggleFftScale.textContent = `Scale: ${currentFftScale.toUpperCase()}`;
        renderFftChart();
        renderBandwidthChart();
    });

    el.toggleFftRange.addEventListener('click', () => {
        currentFftRange = currentFftRange === 8000 ? 20000 : 8000;
        el.toggleFftRange.textContent = `Range: ${currentFftRange / 1000}kHz`;
        renderFftChart();
        renderBandwidthChart();
    });

    // Canvas Mouse Tooltips setup
    setupCanvasTooltips();
}

function resizeCanvases() {
    const scale = window.devicePixelRatio || 1;
    const canvases = [el.canvasWaveform, el.canvasFft, el.canvasBandwidth, el.recWaveCanvas];

    canvases.forEach(canvas => {
        const rect = canvas.getBoundingClientRect();
        canvas.width = rect.width * scale;
        canvas.height = rect.height * scale;
    });
}

// -------------------------------------------------------------
// AUDIO RECORDING LOGIC
// -------------------------------------------------------------
async function toggleRecording() {
    if (isRecording) {
        stopRecording();
    } else {
        await startRecording();
    }
}

async function startRecording() {
    recordedChunks = [];
    isRecording = true;

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

        // Setup audio processing for live recording visualizer
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') await audioCtx.resume();

        const source = audioCtx.createMediaStreamSource(stream);
        analyserNode = audioCtx.createAnalyser();
        analyserNode.fftSize = 512;
        source.connect(analyserNode);

        mediaRecorder = new MediaRecorder(stream);
        mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) recordedChunks.push(e.data);
        };

        mediaRecorder.onstop = async () => {
            const blob = new Blob(recordedChunks, { type: 'audio/webm' });
            processAudioBlob(blob, 'Recorded Speech');

            // Clean up microphone stream tracks
            stream.getTracks().forEach(track => track.stop());
        };

        mediaRecorder.start(100);

        // UI Updates
        el.btnRecord.innerHTML = `<svg width="18" height="18" fill="currentColor" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg> Stop Recording`;
        el.btnRecord.classList.add('btn-recording');
        el.recorderOverlay.style.display = 'block';
        el.btnUpload.setAttribute('disabled', 'true');

        recordStartTime = Date.now();
        recordInterval = setInterval(updateRecordHUD, 50);
        drawLiveRecWave();

    } catch (err) {
        console.error('Error accessing microphone:', err);
        alert('Could not access microphone. Please verify permissions.');
        isRecording = false;
    }
}

function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
    }

    isRecording = false;
    clearInterval(recordInterval);
    cancelAnimationFrame(animationFrameId);

    el.btnRecord.innerHTML = `<svg width="18" height="18" fill="currentColor" viewBox="0 0 24 24"><path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z"/></svg> Record Voice`;
    el.btnRecord.classList.remove('btn-recording');
    el.recorderOverlay.style.display = 'none';
    el.btnUpload.removeAttribute('disabled');
}

function updateRecordHUD() {
    const diff = Date.now() - recordStartTime;
    const sec = Math.floor(diff / 1000);
    const ms = Math.floor((diff % 1000) / 100);
    el.recTimer.textContent = `00:${sec.toString().padStart(2, '0')}.${ms}`;
}

function drawLiveRecWave() {
    if (!isRecording) return;

    const scale = window.devicePixelRatio || 1;
    const canvas = el.recWaveCanvas;
    const W = canvas.width;
    const H = canvas.height;

    animationFrameId = requestAnimationFrame(drawLiveRecWave);

    const bufferLength = analyserNode.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    analyserNode.getByteTimeDomainData(dataArray);

    ctx.rec.clearRect(0, 0, W, H);
    ctx.rec.lineWidth = 3 * scale;

    // Glow effect
    ctx.rec.shadowBlur = 8 * scale;
    ctx.rec.shadowColor = '#0088ff';

    const grad = ctx.rec.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, '#0088ff');
    grad.addColorStop(1, '#00d4ff');
    ctx.rec.strokeStyle = grad;

    ctx.rec.beginPath();
    const sliceWidth = W / bufferLength;
    let x = 0;

    for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i] / 128.0; // 0.0 to 2.0
        const y = (v * H) / 2;

        if (i === 0) {
            ctx.rec.moveTo(x, y);
        } else {
            ctx.rec.lineTo(x, y);
        }
        x += sliceWidth;
    }

    ctx.rec.lineTo(W, H / 2);
    ctx.rec.stroke();
    ctx.rec.shadowBlur = 0; // reset
}

// -------------------------------------------------------------
// FILE LOADING AND DECODING
// -------------------------------------------------------------
function handleFileSelect(e) {
    if (e.target.files.length > 0) {
        processAudioFile(e.target.files[0]);
    }
}

async function processAudioFile(file) {
    el.fileNameLabel.textContent = file.name;
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            await processAudioArrayBuffer(e.target.result, file.name);
        } catch (err) {
            console.error('Decoding error:', err);
            alert('Failed to decode audio file. Please try another standard format.');
        }
    };
    reader.readAsArrayBuffer(file);
}

async function processAudioBlob(blob, name) {
    el.fileNameLabel.textContent = name;
    const arrayBuffer = await blob.arrayBuffer();
    try {
        await processAudioArrayBuffer(arrayBuffer, name);
    } catch (err) {
        console.error('Decoding error:', err);
        alert('Failed to decode recorded voice. Retrying microphone interface might solve it.');
    }
}

async function processAudioArrayBuffer(arrayBuffer, name) {
    // Show spinner or transition loader
    el.fileNameLabel.innerHTML = `<span class="status-dot animate-pulse"></span> Analyzing Audio...`;

    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') await audioCtx.resume();

    // Reset playback states
    stopPlayback();
    pausedAt = 0;

    // Decode file data
    audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);

    el.fileNameLabel.textContent = name;

    // Extract mono channel data for clean DSP calculations
    const channels = audioBuffer.numberOfChannels;
    const signal = new Float32Array(audioBuffer.length);
    if (channels === 1) {
        signal.set(audioBuffer.getChannelData(0));
    } else {
        // Average stereo channels to mono for analyzer
        const left = audioBuffer.getChannelData(0);
        const right = audioBuffer.getChannelData(1);
        for (let i = 0; i < audioBuffer.length; i++) {
            signal[i] = (left[i] + right[i]) / 2;
        }
    }

    // Try parsing bit-depth. If it's a WAV, we can lookup if we read the file header,
    // otherwise default to 16-bit for recording and common sources.
    let bitDepth = '16-bit';
    if (name.toLowerCase().endsWith('.wav')) {
        // Simple heuristic for WAV headers: byte 34 stores block alignment details or bits per sample
        // We can inspect the first 100 bytes of the buffer if we have access to the raw header.
        // For simplicity of decoding, we display a standard DSP evaluation:
        bitDepth = '16-bit PCM';
    } else if (name.toLowerCase().includes('recorded')) {
        bitDepth = '24-bit Float (Internal)';
    } else {
        bitDepth = '16-bit (Standard)';
    }

    // Run DSP Processing
    el.fileNameLabel.innerHTML = `<span class="status-dot animate-pulse" style="background:#00d4ff;box-shadow:0 0 8px #00d4ff;"></span> Running FFT Spectrum Estimation...`;

    // Run async in timeout to allow browser UI updates
    setTimeout(() => {
        runDSPAnalysis(signal, audioBuffer.sampleRate, audioBuffer.duration, channels, bitDepth);
    }, 50);
}

// -------------------------------------------------------------
// DSP ANALYSIS & METRIC POPULATION
// -------------------------------------------------------------
function runDSPAnalysis(signal, sampleRate, duration, channels, bitDepth) {
    // Fill Input Parameters
    dspData.signal = signal;
    dspData.sampleRate = sampleRate;
    dspData.duration = duration;
    dspData.channels = channels;
    dspData.bitDepth = bitDepth;

    // Calculate time metrics
    const stats = extractTimeDomainStats(signal, sampleRate);
    dspData.timeStats = stats;

    // Calculate Welch Power Spectrum density
    // For voice, 2048 is standard.
    const spectrum = computeWelchSpectrum(signal, 2048, 0.5);
    dspData.welchSpectrum = spectrum;

    // Calculate Spectral parameters
    const spectral = extractSpectralStats(spectrum, sampleRate);
    dspData.spectralStats = spectral;

    // Update the UI Fields
    updateUIElements();

    // Show Dashboard
    el.dashboard.classList.add('active');

    // Draw all graphs
    resizeCanvases();
    renderAllCharts();

    // Reset range slider
    el.timeline.max = duration;
    el.timeline.value = 0;
    el.timeCurrent.textContent = formatTime(0);
    el.timeTotal.textContent = formatTime(duration);
}

function updateUIElements() {
    // Inputs
    el.valSignalType.textContent = dspData.channels > 1 ? 'Speech (Stereo Submix)' : 'Speech (Mono)';
    el.valSamplingFreq.innerHTML = `${dspData.sampleRate.toLocaleString()} <span class="param-unit">Hz</span>`;
    el.valDuration.innerHTML = `${dspData.duration.toFixed(3)} <span class="param-unit">s</span>`;
    el.valBitDepth.textContent = dspData.bitDepth;
    el.valChannels.textContent = dspData.channels === 1 ? '1 (Mono)' : `2 (Stereo)`;

    // Outputs
    const ts = dspData.timeStats;
    const ss = dspData.spectralStats;

    el.valPeakFreq.innerHTML = `${ss.peakFreq.toFixed(1)} <span class="param-unit">Hz</span>`;
    el.valBandwidth.innerHTML = `${ss.bandwidth.toFixed(1)} <span class="param-unit">Hz</span>`;
    el.valCentroid.innerHTML = `${ss.centroid.toFixed(1)} <span class="param-unit">Hz</span>`;
    el.valRms.innerHTML = `${ts.rms.toFixed(4)}`;
    el.valMaxAmp.innerHTML = `${ts.maxVal.toFixed(4)}`;
    el.valMinAmp.innerHTML = `${ts.minVal.toFixed(4)}`;
    el.valZcr.innerHTML = `${ts.zcr.toFixed(1)} <span class="param-unit">cross/s</span>`;
    el.valEnergy.innerHTML = `${ts.energy.toFixed(2)}`;
    el.valSnr.innerHTML = `${ts.snr.toFixed(1)} <span class="param-unit">dB</span>`;
}

// -------------------------------------------------------------
// PLAYBACK METRICS
// -------------------------------------------------------------
function togglePlayback() {
    if (isPlaying) {
        pausePlayback();
    } else {
        startPlayback();
    }
}

function startPlayback() {
    if (!audioBuffer) return;

    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }

    // Create play source
    audioSourceNode = audioCtx.createBufferSource();
    audioSourceNode.buffer = audioBuffer;

    // Connect to headphones destination
    audioSourceNode.connect(audioCtx.destination);

    // Create an Analyser for real-time visualization when playing
    // This allows active updating of graphs
    analyserNode = audioCtx.createAnalyser();
    analyserNode.fftSize = 512;
    audioSourceNode.connect(analyserNode);

    // Timeline offset
    const offset = parseFloat(el.timeline.value);

    // Start playback
    audioSourceNode.start(0, offset);
    startTime = audioCtx.currentTime - offset;
    isPlaying = true;

    // Toggle state style
    el.playIcon.style.display = 'none';
    el.pauseIcon.style.display = 'inline';
    el.btnPlay.style.background = '#00d4ff';
    el.btnPlay.style.boxShadow = '0 4px 20px rgba(0, 212, 255, 0.5)';

    // Start tracking position
    trackPlaybackProgress();

    // Stop trigger when play completes
    audioSourceNode.onended = () => {
        if (isPlaying) {
            // Reached natural end
            isPlaying = false;
            pausedAt = 0;
            el.timeline.value = 0;
            el.timeCurrent.textContent = formatTime(0);
            updatePlayButtonUI();
            cancelAnimationFrame(animationFrameId);
            renderWaveformChart(); // clear playheads
        }
    };
}

function pausePlayback() {
    if (!audioSourceNode || !isPlaying) return;

    audioSourceNode.stop();
    pausedAt = audioCtx.currentTime - startTime;
    isPlaying = false;

    updatePlayButtonUI();
    cancelAnimationFrame(animationFrameId);
}

function stopPlayback() {
    if (audioSourceNode) {
        try {
            audioSourceNode.stop();
        } catch (e) { }
        audioSourceNode = null;
    }
    isPlaying = false;
    updatePlayButtonUI();
    cancelAnimationFrame(animationFrameId);
}

function updatePlayButtonUI() {
    el.playIcon.style.display = 'inline';
    el.pauseIcon.style.display = 'none';
    el.btnPlay.style.background = 'var(--primary)';
    el.btnPlay.style.boxShadow = '0 4px 15px rgba(0, 136, 255, 0.4)';
}

function handleTimelineSeek(e) {
    const val = parseFloat(e.target.value);
    el.timeCurrent.textContent = formatTime(val);

    if (isPlaying) {
        stopPlayback();
        el.timeline.value = val;
        startPlayback();
    } else {
        pausedAt = val;
        renderWaveformChart(); // redraw playhead line
    }
}

function trackPlaybackProgress() {
    if (!isPlaying) return;

    const elapsed = audioCtx.currentTime - startTime;
    el.timeline.value = elapsed;
    el.timeCurrent.textContent = formatTime(elapsed);

    renderWaveformChart(); // Dynamic redraw for playhead line

    animationFrameId = requestAnimationFrame(trackPlaybackProgress);
}

// -------------------------------------------------------------
// VISUALIZATION CHART RENDERERS (CANVAS API)
// -------------------------------------------------------------
function renderAllCharts() {
    renderWaveformChart();
    renderFftChart();
    renderBandwidthChart();
}

// 1. WAVEFORM CANVAS
function renderWaveformChart() {
    const scale = window.devicePixelRatio || 1;
    const canvas = el.canvasWaveform;
    const W = canvas.width;
    const H = canvas.height;
    const signal = dspData.signal;

    if (!signal) return;

    ctx.wave.clearRect(0, 0, W, H);

    const length = signal.length;
    const step = Math.ceil(length / W);
    const midY = H / 2;

    // Draw background Grid lines
    ctx.wave.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.wave.lineWidth = 1 * scale;
    const gridCols = 8;
    for (let i = 1; i < gridCols; i++) {
        const x = (i * W) / gridCols;
        ctx.wave.beginPath();
        ctx.wave.moveTo(x, 0);
        ctx.wave.lineTo(x, H);
        ctx.wave.stroke();
    }
    const gridRows = 4;
    for (let i = 1; i < gridRows; i++) {
        const y = (i * H) / gridRows;
        ctx.wave.beginPath();
        ctx.wave.moveTo(0, y);
        ctx.wave.lineTo(W, y);
        ctx.wave.stroke();
    }

    // Draw main waveform
    const grad = ctx.wave.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#00d4ff');
    grad.addColorStop(0.5, '#0088ff');
    grad.addColorStop(1, '#00d4ff');
    ctx.wave.strokeStyle = grad;
    ctx.wave.lineWidth = 1.2 * scale;
    ctx.wave.beginPath();

    for (let x = 0; x < W; x++) {
        const index = x * step;
        if (index >= length) break;

        let min = 1.0;
        let max = -1.0;

        for (let j = 0; j < step; j++) {
            const val = signal[index + j];
            if (val < min) min = val;
            if (val > max) max = val;
        }

        // draw limits
        const topY = midY - (max * midY * 0.9);
        const botY = midY - (min * midY * 0.9);

        ctx.wave.moveTo(x * scale, topY);
        ctx.wave.lineTo(x * scale, botY);
    }
    ctx.wave.stroke();

    // Draw Playhead
    const currentProgress = parseFloat(el.timeline.value) / dspData.duration;
    if (currentProgress > 0) {
        const playHeadX = currentProgress * (W / scale);

        ctx.wave.shadowBlur = 8 * scale;
        ctx.wave.shadowColor = '#0088ff';
        ctx.wave.strokeStyle = '#0088ff';
        ctx.wave.lineWidth = 1.5 * scale;

        ctx.wave.beginPath();
        ctx.wave.moveTo(playHeadX * scale, 0);
        ctx.wave.lineTo(playHeadX * scale, H);
        ctx.wave.stroke();

        // Playhead handle
        ctx.wave.fillStyle = '#0088ff';
        ctx.wave.beginPath();
        ctx.wave.arc(playHeadX * scale, 0, 5 * scale, 0, 2 * Math.PI);
        ctx.wave.arc(playHeadX * scale, H, 5 * scale, 0, 2 * Math.PI);
        ctx.wave.fill();
        ctx.wave.shadowBlur = 0;
    }
}

// 2. FFT FREQUENCY SPECTRUM
function renderFftChart() {
    const scale = window.devicePixelRatio || 1;
    const canvas = el.canvasFft;
    const W = canvas.width;
    const H = canvas.height;
    const spectrum = dspData.welchSpectrum;
    const sampleRate = dspData.sampleRate;

    if (!spectrum) return;

    ctx.fft.clearRect(0, 0, W, H);

    const numBins = spectrum.length;
    const maxFreq = sampleRate / 2;
    const df = sampleRate / (numBins * 2);

    // Determine horizontal limit in bins
    const maxBinLimit = Math.min(numBins - 1, Math.floor(currentFftRange / df));

    // Draw Axis grid lines
    ctx.fft.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.fft.lineWidth = 1 * scale;
    ctx.fft.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.fft.font = `${9 * scale}px Space Grotesk`;

    // Horizontal markers
    const dbs = [0, -10, -20, -30, -40, -50, -60];
    dbs.forEach(db => {
        const y = dbToY(db, H, scale);
        ctx.fft.beginPath();
        ctx.fft.moveTo(0, y);
        ctx.fft.lineTo(W, y);
        ctx.fft.stroke();
        ctx.fft.fillText(`${db} dB`, 8 * scale, y - 4 * scale);
    });

    // Vertical markers (Hz)
    const hzSteps = currentFftRange === 8000 ? [250, 500, 1000, 2000, 3000, 4000, 6000, 8000] : [1000, 2000, 4000, 8000, 12000, 16000, 20000];
    hzSteps.forEach(hz => {
        const x = hzToX(hz, maxBinLimit, df, W, scale);
        if (x < 0 || x > W) return;
        ctx.fft.beginPath();
        ctx.fft.moveTo(x, 0);
        ctx.fft.lineTo(x, H);
        ctx.fft.stroke();

        ctx.fft.fillText(`${hz >= 1000 ? (hz / 1000) + 'k' : hz}Hz`, x + 4 * scale, H - 8 * scale);
    });

    // Plot FFT magnitude path
    const grad = ctx.fft.createLinearGradient(0, H, 0, 0);
    grad.addColorStop(0, 'rgba(0, 136, 255, 0.04)');
    grad.addColorStop(0.5, 'rgba(0, 136, 255, 0.14)');
    grad.addColorStop(1, 'rgba(0, 212, 255, 0.4)');

    ctx.fft.beginPath();
    ctx.fft.moveTo(0, H);

    for (let bin = 0; bin <= maxBinLimit; bin++) {
        const hz = bin * df;
        const x = hzToX(hz, maxBinLimit, df, W, scale);

        const mag = spectrum[bin];
        const db = Math.max(-80, 20 * Math.log10(mag + 1e-6));
        const y = dbToY(db, H, scale);

        if (bin === 0) {
            ctx.fft.lineTo(x, y);
        } else {
            ctx.fft.lineTo(x, y);
        }
    }
    ctx.fft.lineTo(W, H);
    ctx.fft.fillStyle = grad;
    ctx.fft.fill();

    // Outline stroke
    ctx.fft.beginPath();
    for (let bin = 0; bin <= maxBinLimit; bin++) {
        const hz = bin * df;
        const x = hzToX(hz, maxBinLimit, df, W, scale);

        const mag = spectrum[bin];
        const db = Math.max(-80, 20 * Math.log10(mag + 1e-6));
        const y = dbToY(db, H, scale);

        if (bin === 0) {
            ctx.fft.moveTo(x, y);
        } else {
            ctx.fft.lineTo(x, y);
        }
    }
    ctx.fft.strokeStyle = '#0088ff';
    ctx.fft.lineWidth = 2 * scale;
    ctx.fft.stroke();
}

// 3. BANDWIDTH VISUALIZE CHART
function renderBandwidthChart() {
    const scale = window.devicePixelRatio || 1;
    const canvas = el.canvasBandwidth;
    const W = canvas.width;
    const H = canvas.height;
    const spectrum = dspData.welchSpectrum;
    const sampleRate = dspData.sampleRate;
    const ss = dspData.spectralStats;

    if (!spectrum || !ss) return;

    ctx.bw.clearRect(0, 0, W, H);

    const numBins = spectrum.length;
    const df = sampleRate / (numBins * 2);
    const maxBinLimit = Math.min(numBins - 1, Math.floor(currentFftRange / df));

    // Draw baseline FFT area first in deep blue
    ctx.bw.beginPath();
    ctx.bw.moveTo(0, H);
    for (let bin = 0; bin <= maxBinLimit; bin++) {
        const hz = bin * df;
        const x = hzToX(hz, maxBinLimit, df, W, scale);

        const mag = spectrum[bin];
        const db = Math.max(-80, 20 * Math.log10(mag + 1e-6));
        const y = dbToY(db, H, scale);

        if (bin === 0) {
            ctx.bw.lineTo(x, y);
        } else {
            ctx.bw.lineTo(x, y);
        }
    }
    ctx.bw.lineTo(W, H);
    ctx.bw.fillStyle = 'rgba(0, 136, 255, 0.06)';
    ctx.bw.fill();

    // Outline baseline
    ctx.bw.beginPath();
    for (let bin = 0; bin <= maxBinLimit; bin++) {
        const hz = bin * df;
        const x = hzToX(hz, maxBinLimit, df, W, scale);

        const mag = spectrum[bin];
        const db = Math.max(-80, 20 * Math.log10(mag + 1e-6));
        const y = dbToY(db, H, scale);

        if (bin === 0) {
            ctx.bw.moveTo(x, y);
        } else {
            ctx.bw.lineTo(x, y);
        }
    }
    ctx.bw.strokeStyle = 'rgba(0, 212, 255, 0.35)';
    ctx.bw.lineWidth = 1 * scale;
    ctx.bw.stroke();

    // Shading Bandwidth Region (between ss.lowerCutoff and ss.upperCutoff)
    const lowerX = hzToX(ss.lowerCutoff, maxBinLimit, df, W, scale);
    const upperX = hzToX(ss.upperCutoff, maxBinLimit, df, W, scale);

    ctx.bw.save();

    // Create stencil clipping path for bandwidth area
    ctx.bw.beginPath();
    ctx.bw.moveTo(lowerX, H);

    const startBin = Math.floor(ss.lowerCutoff / df);
    const endBin = Math.min(maxBinLimit, Math.ceil(ss.upperCutoff / df));

    for (let bin = startBin; bin <= endBin; bin++) {
        const hz = bin * df;
        const x = hzToX(hz, maxBinLimit, df, W, scale);
        const mag = spectrum[bin];
        const db = Math.max(-80, 20 * Math.log10(mag + 1e-6));
        const y = dbToY(db, H, scale);
        ctx.bw.lineTo(x, y);
    }

    ctx.bw.lineTo(upperX, H);
    ctx.bw.closePath();
    ctx.bw.fillStyle = 'rgba(0, 136, 255, 0.22)';
    ctx.bw.fill();

    // Neon glow line over the active band
    ctx.bw.shadowBlur = 8 * scale;
    ctx.bw.shadowColor = '#0088ff';
    ctx.bw.beginPath();
    for (let bin = startBin; bin <= endBin; bin++) {
        const hz = bin * df;
        const x = hzToX(hz, maxBinLimit, df, W, scale);
        const mag = spectrum[bin];
        const db = Math.max(-80, 20 * Math.log10(mag + 1e-6));
        const y = dbToY(db, H, scale);
        if (bin === startBin) {
            ctx.bw.moveTo(x, y);
        } else {
            ctx.bw.lineTo(x, y);
        }
    }
    ctx.bw.strokeStyle = '#0088ff';
    ctx.bw.lineWidth = 3 * scale;
    ctx.bw.stroke();

    ctx.bw.restore(); // clears shadow blur and clips

    // Highlight vertical cutoff frequencies
    ctx.bw.strokeStyle = 'rgba(0, 136, 255, 0.6)';
    ctx.bw.lineWidth = 1.5 * scale;
    ctx.bw.setLineDash([4 * scale, 4 * scale]);

    // Lower cutoff vertical line
    ctx.bw.beginPath();
    ctx.bw.moveTo(lowerX, 0);
    ctx.bw.lineTo(lowerX, H);
    ctx.bw.stroke();

    // Upper cutoff vertical line
    ctx.bw.beginPath();
    ctx.bw.moveTo(upperX, 0);
    ctx.bw.lineTo(upperX, H);
    ctx.bw.stroke();

    ctx.bw.setLineDash([]); // reset

    // Draw the -10dB horizontal threshold line
    const threshDb = -10;
    const peakDb = Math.max(-80, 20 * Math.log10(ss.maxMag + 1e-6));
    const threshDbLvl = peakDb + threshDb;
    const threshY = dbToY(threshDbLvl, H, scale);

    ctx.bw.strokeStyle = 'rgba(239, 68, 68, 0.4)';
    ctx.bw.lineWidth = 1 * scale;
    ctx.bw.setLineDash([3 * scale, 3 * scale]);
    ctx.bw.beginPath();
    ctx.bw.moveTo(0, threshY);
    ctx.bw.lineTo(W, threshY);
    ctx.bw.stroke();
    ctx.bw.setLineDash([]);

    // Text descriptions overlay
    ctx.bw.fillStyle = '#cbd5e1';
    ctx.bw.font = `${10 * scale}px Space Grotesk`;

    // Labels for cutoff lines
    ctx.bw.fillText(`-10dB Cutoff Level (${threshDbLvl.toFixed(1)} dB)`, 6 * scale, threshY - 4 * scale);

    ctx.bw.fillStyle = '#00d4ff';
    ctx.bw.fillText(`FL: ${ss.lowerCutoff.toFixed(0)} Hz`, lowerX + 6 * scale, 24 * scale);

    ctx.bw.fillStyle = '#00d4ff';
    ctx.bw.fillText(`FU: ${ss.upperCutoff.toFixed(0)} Hz`, upperX - 70 * scale, 24 * scale);

    // Centroid marker dot
    const centroidX = hzToX(ss.centroid, maxBinLimit, df, W, scale);
    if (centroidX >= 0 && centroidX <= W) {
        ctx.bw.fillStyle = '#ffffff';
        ctx.bw.shadowBlur = 10 * scale;
        ctx.bw.shadowColor = '#ffffff';
        ctx.bw.beginPath();
        ctx.bw.arc(centroidX, dbToY(-12, H, scale), 5 * scale, 0, 2 * Math.PI);
        ctx.bw.fill();

        ctx.bw.shadowBlur = 0;
        ctx.bw.fillText(`Spectral Centroid: ${ss.centroid.toFixed(0)} Hz`, centroidX + 8 * scale, dbToY(-12, H, scale) + 4 * scale);
    }
}

// -------------------------------------------------------------
// TOOLTIP HANDLERS FOR CHARTS
// -------------------------------------------------------------
function setupCanvasTooltips() {
    // 1. Wave Tooltip
    el.canvasWaveform.addEventListener('mousemove', (e) => {
        if (!dspData.signal) return;
        const rect = el.canvasWaveform.getBoundingClientRect();
        const pct = (e.clientX - rect.left) / rect.width;
        const time = pct * dspData.duration;

        el.tooltipWave.style.opacity = 1;
        el.tooltipWave.style.left = `${e.clientX + 10}px`;
        el.tooltipWave.style.top = `${e.clientY - 30}px`;
        el.tooltipWave.textContent = `Time: ${time.toFixed(3)} s`;
        el.waveReadout.textContent = `Cursor: ${time.toFixed(3)}s`;
    });

    el.canvasWaveform.addEventListener('mouseleave', () => {
        el.tooltipWave.style.opacity = 0;
        el.waveReadout.textContent = '';
    });

    // 2. FFT Tooltip
    el.canvasFft.addEventListener('mousemove', (e) => {
        if (!dspData.welchSpectrum) return;
        const stats = getFreqDbFromMouse(e, el.canvasFft);
        if (!stats) return;

        el.tooltipFft.style.opacity = 1;
        el.tooltipFft.style.left = `${e.clientX + 10}px`;
        el.tooltipFft.style.top = `${e.clientY - 45}px`;
        el.tooltipFft.innerHTML = `Freq: ${stats.hz.toFixed(0)} Hz<br>Magnitude: ${stats.db.toFixed(1)} dB`;
        el.fftReadout.textContent = `Cursor: ${stats.hz.toFixed(0)} Hz | ${stats.db.toFixed(1)} dB`;
    });

    el.canvasFft.addEventListener('mouseleave', () => {
        el.tooltipFft.style.opacity = 0;
        el.fftReadout.textContent = '';
    });

    // 3. Bandwidth Tooltip
    el.canvasBandwidth.addEventListener('mousemove', (e) => {
        if (!dspData.welchSpectrum) return;
        const stats = getFreqDbFromMouse(e, el.canvasBandwidth);
        if (!stats) return;

        el.tooltipBw.style.opacity = 1;
        el.tooltipBw.style.left = `${e.clientX + 10}px`;
        el.tooltipBw.style.top = `${e.clientY - 45}px`;
        el.tooltipBw.innerHTML = `Freq: ${stats.hz.toFixed(0)} Hz<br>Level: ${stats.db.toFixed(1)} dB`;
        el.bwReadout.textContent = `Cursor: ${stats.hz.toFixed(0)} Hz | ${stats.db.toFixed(1)} dB`;
    });

    el.canvasBandwidth.addEventListener('mouseleave', () => {
        el.tooltipBw.style.opacity = 0;
        el.bwReadout.textContent = '';
    });
}

function getFreqDbFromMouse(mouseEvent, canvasEl) {
    const rect = canvasEl.getBoundingClientRect();
    const scale = window.devicePixelRatio || 1;
    const xPct = (mouseEvent.clientX - rect.left) / rect.width;
    const yPct = (mouseEvent.clientY - rect.top) / rect.height;

    const numBins = dspData.welchSpectrum.length;
    const df = dspData.sampleRate / (numBins * 2);
    const maxBinLimit = Math.min(numBins - 1, Math.floor(currentFftRange / df));

    // Calculate Hz matching mouse X
    let hz = 0;
    if (currentFftScale === 'log') {
        const minHz = 20; // lower boundary for visual log
        const logMin = Math.log10(minHz);
        const logMax = Math.log10(currentFftRange);
        hz = Math.pow(10, logMin + xPct * (logMax - logMin));
    } else {
        hz = xPct * currentFftRange;
    }

    const binIndex = Math.min(numBins - 1, Math.max(0, Math.floor(hz / df)));
    const mag = dspData.welchSpectrum[binIndex];
    const db = Math.max(-80, 20 * Math.log10(mag + 1e-6));

    return { hz, db };
}

// -------------------------------------------------------------
// HELPER CONVERSIONS & SCALERS
// -------------------------------------------------------------
function hzToX(hz, maxBinLimit, df, W, scale) {
    const totalMaxFreq = maxBinLimit * df;
    if (currentFftScale === 'log') {
        const minHz = 20;
        if (hz < minHz) hz = minHz;
        const logMin = Math.log10(minHz);
        const logMax = Math.log10(currentFftRange);
        const pct = (Math.log10(hz) - logMin) / (logMax - logMin);
        return pct * W;
    } else {
        const pct = hz / currentFftRange;
        return pct * W;
    }
}

function dbToY(db, H, scale) {
    const minDb = -65;
    const maxDb = 0;
    const margin = 20 * scale; // safety offset from margins

    // Scale db to canvas height
    let pct = (db - minDb) / (maxDb - minDb);
    if (pct < 0) pct = 0;
    if (pct > 1) pct = 1;

    return H - margin - pct * (H - 2 * margin);
}

function formatTime(secs) {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    const ms = Math.floor((secs % 1) * 100);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
}

// Run bootstrap process
window.onload = init;
