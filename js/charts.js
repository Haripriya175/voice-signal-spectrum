/* Charts interaction layer and resizing listeners */

import { drawWaveform, drawFFT, drawBandwidth, drawQualityGauge } from './visualization.js';
import { exportCanvasToPNG } from '../utils/export.js';

export function setupChartInteractions(state, canvases, updateTrigger) {
    const scaleToggle = document.getElementById('toggle-fft-scale');
    const rangeToggle = document.getElementById('toggle-fft-range');
    const downloadBtn = document.getElementById('btn-download-charts');
    
    // Scale toggle
    if (scaleToggle) {
        scaleToggle.addEventListener('click', () => {
            state.scaleType = state.scaleType === 'linear' ? 'log' : 'linear';
            scaleToggle.textContent = `Scale: ${state.scaleType.toUpperCase()}`;
            updateTrigger();
        });
    }
    
    // Frequency range toggle
    if (rangeToggle) {
        rangeToggle.addEventListener('click', () => {
            state.maxFreqHz = state.maxFreqHz === 8000 ? 20000 : 8000;
            rangeToggle.textContent = `Range: ${state.maxFreqHz / 1000}kHz`;
            updateTrigger();
        });
    }
    
    // Export PNG handler
    if (downloadBtn) {
        downloadBtn.addEventListener('click', () => {
            const keys = Object.keys(canvases);
            keys.forEach(key => {
                if (canvases[key]) {
                    exportCanvasToPNG(canvases[key], `${key}_export.png`);
                }
            });
        });
    }
}

/**
 * Recalculates canvas widths based on CSS box models.
 */
export function resizeCanvases(canvases) {
    const scale = window.devicePixelRatio || 1;
    const keys = Object.keys(canvases);
    
    keys.forEach(key => {
        const canvas = canvases[key];
        if (canvas) {
            const rect = canvas.getBoundingClientRect();
            canvas.width = rect.width * scale;
            canvas.height = rect.height * scale;
            
            // Set scale factor for High-DPI screens
            const ctx = canvas.getContext('2d');
            ctx.resetTransform();
            ctx.scale(1, 1);
        }
    });
}
