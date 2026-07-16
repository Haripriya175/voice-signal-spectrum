/* Canvas 2D Rendering Engine for Voice/IT charts */

/**
 * Draws the Time-domain waveform.
 */
export function drawWaveform(ctx, canvas, signal, playheadProgress = 0, theme = 'dark') {
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    
    if (!signal || signal.length === 0) return;
    
    const scale = window.devicePixelRatio || 1;
    const len = signal.length;
    const step = Math.ceil(len / W);
    const midY = H / 2;
    
    // Draw background grid lines
    ctx.strokeStyle = theme === 'light' ? 'rgba(0, 102, 204, 0.05)' : 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 1 * scale;
    const cols = 8;
    for (let i = 1; i < cols; i++) {
        const x = (i * W) / cols;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
    }
    const rows = 4;
    for (let i = 1; i < rows; i++) {
        const y = (i * H) / rows;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
    }
    
    // Get colors
    let strokeGrad = ctx.createLinearGradient(0, 0, 0, H);
    if (theme === 'love') {
        strokeGrad.addColorStop(0, '#ff6b8b');
        strokeGrad.addColorStop(0.5, '#ff2d55');
        strokeGrad.addColorStop(1, '#ff6b8b');
    } else {
        strokeGrad.addColorStop(0, '#00e5ff');
        strokeGrad.addColorStop(0.5, '#0088ff');
        strokeGrad.addColorStop(1, '#00e5ff');
    }
    
    ctx.strokeStyle = strokeGrad;
    ctx.lineWidth = 1.2 * scale;
    ctx.beginPath();
    
    for (let x = 0; x < W; x++) {
        const idx = x * step;
        if (idx >= len) break;
        
        let min = 1.0;
        let max = -1.0;
        for (let j = 0; j < step; j++) {
            const val = signal[idx + j];
            if (val < min) min = val;
            if (val > max) max = val;
        }
        
        const topY = midY - (max * midY * 0.9);
        const botY = midY - (min * midY * 0.9);
        
        ctx.moveTo(x, topY);
        ctx.lineTo(x, botY);
    }
    ctx.stroke();
    
    // Draw Playhead line
    if (playheadProgress > 0 && playheadProgress <= 1.0) {
        const playX = playheadProgress * W;
        ctx.strokeStyle = theme === 'love' ? '#ff2d55' : '#00e5ff';
        ctx.lineWidth = 1.5 * scale;
        ctx.shadowBlur = 8 * scale;
        ctx.shadowColor = theme === 'love' ? '#ff2d55' : '#00e5ff';
        
        ctx.beginPath();
        ctx.moveTo(playX, 0);
        ctx.lineTo(playX, H);
        ctx.stroke();
        
        ctx.shadowBlur = 0; // reset
    }
}

/**
 * Draws the FFT Frequency Spectrum.
 */
export function drawFFT(ctx, canvas, spectrum, sampleRate, maxFreqHz = 8000, scaleType = 'linear', theme = 'dark') {
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    
    if (!spectrum || spectrum.length === 0) return;
    
    const scale = window.devicePixelRatio || 1;
    const numBins = spectrum.length;
    const df = sampleRate / (numBins * 2);
    const maxBinLimit = Math.min(numBins - 1, Math.floor(maxFreqHz / df));
    
    // Setup background grid
    ctx.strokeStyle = theme === 'light' ? 'rgba(0,102,204,0.05)' : 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 1 * scale;
    ctx.fillStyle = theme === 'light' ? 'rgba(0, 0, 0, 0.4)' : 'rgba(255, 255, 255, 0.3)';
    ctx.font = `${9 * scale}px Space Grotesk`;
    
    // Y-axis grid (dB levels from 0dB to -60dB)
    const dbs = [0, -10, -20, -30, -40, -50, -60];
    dbs.forEach(db => {
        const y = dbToY(db, H, scale);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
        ctx.fillText(`${db} dB`, 8 * scale, y - 4 * scale);
    });
    
    // X-axis grid (Hz levels)
    const hzSteps = maxFreqHz === 8000 ? [500, 1000, 2000, 4000, 6000, 8000] : [1000, 2000, 4000, 8000, 12000, 16000, 20000];
    hzSteps.forEach(hz => {
        const x = hzToX(hz, maxBinLimit, df, W, scaleType, maxFreqHz);
        if (x < 0 || x > W) return;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
        ctx.fillText(`${hz >= 1000 ? (hz / 1000) + 'k' : hz}Hz`, x + 4 * scale, H - 6 * scale);
    });
    
    // Fill spectrum gradient path
    let fillGrad = ctx.createLinearGradient(0, H, 0, 0);
    if (theme === 'love') {
        fillGrad.addColorStop(0, 'rgba(255, 45, 85, 0.03)');
        fillGrad.addColorStop(0.5, 'rgba(255, 45, 85, 0.15)');
        fillGrad.addColorStop(1, 'rgba(255, 107, 139, 0.35)');
    } else {
        fillGrad.addColorStop(0, 'rgba(0, 136, 255, 0.03)');
        fillGrad.addColorStop(0.5, 'rgba(0, 136, 255, 0.15)');
        fillGrad.addColorStop(1, 'rgba(0, 229, 255, 0.35)');
    }
    
    ctx.beginPath();
    ctx.moveTo(0, H);
    
    for (let bin = 0; bin <= maxBinLimit; bin++) {
        const hz = bin * df;
        const x = hzToX(hz, maxBinLimit, df, W, scaleType, maxFreqHz);
        const db = Math.max(-70, 20 * Math.log10(spectrum[bin] + 1e-6));
        const y = dbToY(db, H, scale);
        ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.fillStyle = fillGrad;
    ctx.fill();
    
    // Draw Outline path
    ctx.beginPath();
    for (let bin = 0; bin <= maxBinLimit; bin++) {
        const hz = bin * df;
        const x = hzToX(hz, maxBinLimit, df, W, scaleType, maxFreqHz);
        const db = Math.max(-70, 20 * Math.log10(spectrum[bin] + 1e-6));
        const y = dbToY(db, H, scale);
        if (bin === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = theme === 'love' ? '#ff2d55' : '#0088ff';
    ctx.lineWidth = 2 * scale;
    ctx.stroke();
}

/**
 * Draws the Bandwidth Cutoff analysis.
 */
export function drawBandwidth(ctx, canvas, spectrum, sampleRate, lowerCutoff, upperCutoff, centroid, maxFreqHz = 8000, theme = 'dark') {
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    
    if (!spectrum || spectrum.length === 0) return;
    
    const scale = window.devicePixelRatio || 1;
    const numBins = spectrum.length;
    const df = sampleRate / (numBins * 2);
    const maxBinLimit = Math.min(numBins - 1, Math.floor(maxFreqHz / df));
    
    // Draw baseline spectrum in dim color
    ctx.beginPath();
    for (let bin = 0; bin <= maxBinLimit; bin++) {
        const hz = bin * df;
        const x = hzToX(hz, maxBinLimit, df, W, 'linear', maxFreqHz);
        const db = Math.max(-70, 20 * Math.log10(spectrum[bin] + 1e-6));
        const y = dbToY(db, H, scale);
        if (bin === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = theme === 'love' ? 'rgba(255,107,139,0.2)' : 'rgba(0,136,255,0.2)';
    ctx.lineWidth = 1 * scale;
    ctx.stroke();
    
    // Highlight bandwidth interval (lowerCutoff to upperCutoff)
    const lowerX = hzToX(lowerCutoff, maxBinLimit, df, W, 'linear', maxFreqHz);
    const upperX = hzToX(upperCutoff, maxBinLimit, df, W, 'linear', maxFreqHz);
    
    const startBin = Math.max(0, Math.floor(lowerCutoff / df));
    const endBin = Math.min(maxBinLimit, Math.ceil(upperCutoff / df));
    
    // Stencil clipping highlight fill
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(lowerX, H);
    for (let bin = startBin; bin <= endBin; bin++) {
        const hz = bin * df;
        const x = hzToX(hz, maxBinLimit, df, W, 'linear', maxFreqHz);
        const db = Math.max(-70, 20 * Math.log10(spectrum[bin] + 1e-6));
        const y = dbToY(db, H, scale);
        ctx.lineTo(x, y);
    }
    ctx.lineTo(upperX, H);
    ctx.closePath();
    ctx.fillStyle = theme === 'love' ? 'rgba(255, 45, 85, 0.22)' : 'rgba(0, 229, 255, 0.22)';
    ctx.fill();
    
    // Bright outline over bandwidth band
    ctx.shadowBlur = 6 * scale;
    ctx.shadowColor = theme === 'love' ? '#ff2d55' : '#00e5ff';
    ctx.beginPath();
    for (let bin = startBin; bin <= endBin; bin++) {
        const hz = bin * df;
        const x = hzToX(hz, maxBinLimit, df, W, 'linear', maxFreqHz);
        const db = Math.max(-70, 20 * Math.log10(spectrum[bin] + 1e-6));
        const y = dbToY(db, H, scale);
        if (bin === startBin) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = theme === 'love' ? '#ff2d55' : '#00e5ff';
    ctx.lineWidth = 2.5 * scale;
    ctx.stroke();
    ctx.restore();
    
    // Draw vertical dotted cutoff lines
    ctx.strokeStyle = theme === 'love' ? 'rgba(255,45,85,0.6)' : 'rgba(0,229,255,0.6)';
    ctx.lineWidth = 1.5 * scale;
    ctx.setLineDash([4 * scale, 4 * scale]);
    
    ctx.beginPath();
    ctx.moveTo(lowerX, 0);
    ctx.lineTo(lowerX, H);
    ctx.moveTo(upperX, 0);
    ctx.lineTo(upperX, H);
    ctx.stroke();
    ctx.setLineDash([]); // reset
    
    // Draw Centroid dot indicator
    const centX = hzToX(centroid, maxBinLimit, df, W, 'linear', maxFreqHz);
    if (centX >= 0 && centX <= W) {
        ctx.fillStyle = theme === 'light' ? '#000' : '#ffffff';
        ctx.shadowBlur = 8 * scale;
        ctx.shadowColor = theme === 'light' ? 'rgba(0,0,0,0.5)' : '#ffffff';
        ctx.beginPath();
        ctx.arc(centX, dbToY(-15, H, scale), 5 * scale, 0, 2 * Math.PI);
        ctx.fill();
        ctx.shadowBlur = 0;
        
        ctx.fillStyle = theme === 'light' ? '#333' : '#c3d6eb';
        ctx.font = `${10 * scale}px Space Grotesk`;
        ctx.fillText(`Centroid: ${centroid.toFixed(0)}Hz`, centX + 8 * scale, dbToY(-15, H, scale) + 4 * scale);
    }
}

/**
 * Draws circular gauge for quality score
 */
export function drawQualityGauge(ctx, canvas, score, label = 'VOICE SCORE', theme = 'dark') {
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    
    const scale = window.devicePixelRatio || 1;
    const cx = W / 2;
    const cy = H / 2;
    const r = Math.min(cx, cy) * 0.75;
    
    // Background track circle
    ctx.strokeStyle = theme === 'light' ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 12 * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, 2 * Math.PI);
    ctx.stroke();
    
    // Active progress arc
    let arcColor = theme === 'love' ? '#ff2d55' : '#0088ff';
    if (score >= 80) arcColor = '#00e676';
    else if (score < 40) arcColor = '#ff4766';
    
    ctx.strokeStyle = arcColor;
    ctx.lineWidth = 12 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    // Map score (0 to 100) to radians (-0.5pi to 1.5pi)
    const endAngle = -0.5 * Math.PI + (score / 100) * 2 * Math.PI;
    ctx.arc(cx, cy, r, -0.5 * Math.PI, endAngle);
    ctx.stroke();
    
    // Text values inside gauge
    ctx.fillStyle = theme === 'light' ? '#1f2d3d' : '#ffffff';
    ctx.font = `bold ${32 * scale}px Space Grotesk`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${score}`, cx, cy - 5 * scale);
    
    ctx.fillStyle = theme === 'light' ? '#5a6e85' : '#9ab4d0';
    ctx.font = `${10 * scale}px Inter`;
    ctx.fillText(label, cx, cy + 22 * scale);
}

/**
 * Helper conversions for Canvas coordinates mapping.
 */
function dbToY(db, H, scale) {
    const minDb = -65;
    const maxDb = 0;
    const margin = 20 * scale;
    let pct = (db - minDb) / (maxDb - minDb);
    if (pct < 0) pct = 0;
    if (pct > 1) pct = 1;
    return H - margin - pct * (H - 2 * margin);
}

function hzToX(hz, maxBinLimit, df, W, scaleType, maxFreqHz) {
    if (scaleType === 'log') {
        const minHz = 20;
        const clampHz = Math.max(minHz, hz);
        const logMin = Math.log10(minHz);
        const logMax = Math.log10(maxFreqHz);
        const pct = (Math.log10(clampHz) - logMin) / (logMax - logMin);
        return pct * W;
    } else {
        const pct = hz / maxFreqHz;
        return pct * W;
    }
}
export function drawSpectrogram(ctx, canvas, spectrogramData, options) { /* Stubs for secondary graphs in Wave 2 */ }
export function drawRadarChart(ctx, canvas, metrics, options) { /* Stubs for secondary graphs in Wave 2 */ }
