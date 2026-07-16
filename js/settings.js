/* Settings, accessibility options, and persistence */

const SETTINGS_KEY = 'voice_spectrum_analyzer_settings';

const DEFAULT_SETTINGS = {
    fftSize: 2048,
    windowType: 'hann', // 'hann' | 'hamming' | 'blackman' | 'rectangular'
    fontSize: 'medium', // 'small' | 'medium' | 'large'
    noiseReduction: false,
    vadEnabled: true
};

export let currentSettings = { ...DEFAULT_SETTINGS };

export function initSettings() {
    const saved = localStorage.getItem(SETTINGS_KEY);
    if (saved) {
        try {
            currentSettings = { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
        } catch (e) {
            console.error('Failed to parse settings, resetting.', e);
        }
    }
    
    applySettings(currentSettings);
}

export function saveSettings(settings) {
    currentSettings = { ...currentSettings, ...settings };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(currentSettings));
    applySettings(currentSettings);
    
    // Broadcast setting changes for analyzer/pipeline
    window.dispatchEvent(new CustomEvent('settingschanged', { detail: currentSettings }));
}

function applySettings(settings) {
    // Apply accessibility font scale to document element
    const html = document.documentElement;
    if (settings.fontSize === 'small') {
        html.style.fontSize = '14px';
    } else if (settings.fontSize === 'large') {
        html.style.fontSize = '18px';
    } else {
        html.style.fontSize = '16px';
    }
}
