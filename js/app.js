/* Main Application Bootstrap & Shared State Router */

import { initUI } from './ui.js';

// Global Shared State
export const globalState = {
    audioCtx: null,
    audioBuffer: null,
    recordedChunks: [],
    mediaRecorder: null,
    isPlaying: false,
    startTime: 0,
    pausedAt: 0,
    audioSourceNode: null,
    analyserNode: null,
    
    // Loaded signal values for DSP
    signal: null,
    sampleRate: 0,
    duration: 0,
    channels: 1,
    bitDepth: '16-bit PCM',
    fileName: 'None Loaded',
    
    // Stored outputs
    timeStats: null,
    welchSpectrum: null,
    spectralStats: null,
    itStats: null, // Information Theory metrics
    
    // Recording history keys
    recordingHistory: []
};

// Bootstrap the application on page load
window.addEventListener('DOMContentLoaded', () => {
    initUI();
    loadHistoryFromStorage();
    
    // Dispatch system bootstrap event
    window.dispatchEvent(new CustomEvent('appbootstrapped'));
});

// Load recording session storage metadata
function loadHistoryFromStorage() {
    const saved = localStorage.getItem('voice_analyzer_history');
    if (saved) {
        try {
            globalState.recordingHistory = JSON.parse(saved);
        } catch (e) {
            console.error('Failed to parse history metadata', e);
        }
    }
}

export function saveHistoryToStorage(historyItem) {
    globalState.recordingHistory.unshift(historyItem); // Add newest first
    localStorage.setItem('voice_analyzer_history', JSON.stringify(globalState.recordingHistory));
    window.dispatchEvent(new CustomEvent('historyupdated', { detail: globalState.recordingHistory }));
}

export function deleteHistoryItem(id) {
    globalState.recordingHistory = globalState.recordingHistory.filter(item => item.id !== id);
    localStorage.setItem('voice_analyzer_history', JSON.stringify(globalState.recordingHistory));
    window.dispatchEvent(new CustomEvent('historyupdated', { detail: globalState.recordingHistory }));
}

// Global utility helper formatTime (e.g. 02:45.30)
export function formatTime(secs) {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    const ms = Math.floor((secs % 1) * 100);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
}
