/* File Upload, decoding submix, and metadata extraction */

import { globalState } from './app.js';
import { showNotification, showLoading, hideLoading } from './ui.js';

export function initUploadPanel(onFileProcessed) {
    const fileInput = document.getElementById('file-input');
    const dragZone = document.getElementById('drag-zone');
    const uploadBtn = document.getElementById('btn-upload');
    
    if (uploadBtn) {
        uploadBtn.addEventListener('click', () => fileInput.click());
    }
    
    if (fileInput) {
        fileInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                processFile(e.target.files[0], onFileProcessed);
            }
        });
    }
    
    if (dragZone) {
        dragZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dragZone.classList.add('dragover');
        });
        
        dragZone.addEventListener('dragleave', () => {
            dragZone.classList.remove('dragover');
        });
        
        dragZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dragZone.classList.remove('dragover');
            if (e.dataTransfer.files.length > 0) {
                processFile(e.dataTransfer.files[0], onFileProcessed);
            }
        });
        
        dragZone.addEventListener('click', () => fileInput.click());
    }
}

export async function processFile(file, onFileProcessed) {
    const validTypes = ['audio/wav', 'audio/mpeg', 'audio/ogg', 'audio/mp4', 'audio/x-wav', 'audio/x-m4a', 'audio/m4a'];
    const ext = file.name.split('.').pop().toLowerCase();
    const validExtensions = ['wav', 'mp3', 'ogg', 'm4a'];
    
    if (!validTypes.includes(file.type) && !validExtensions.includes(ext)) {
        showNotification('Unsupported format. Please upload WAV, MP3, OGG or M4A.', 'error');
        return;
    }
    
    showLoading(`Decoding ${file.name}...`);
    
    if (!globalState.audioCtx) {
        globalState.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    
    if (globalState.audioCtx.state === 'suspended') {
        await globalState.audioCtx.resume();
    }
    
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const arrayBuffer = e.target.result;
            const decodedBuffer = await globalState.audioCtx.decodeAudioData(arrayBuffer);
            
            globalState.audioBuffer = decodedBuffer;
            globalState.duration = decodedBuffer.duration;
            globalState.sampleRate = decodedBuffer.sampleRate;
            globalState.channels = decodedBuffer.numberOfChannels;
            globalState.fileName = file.name;
            
            // Extract mono channel data
            const signal = new Float32Array(decodedBuffer.length);
            if (decodedBuffer.numberOfChannels === 1) {
                signal.set(decodedBuffer.getChannelData(0));
            } else {
                // Average stereo channels
                const left = decodedBuffer.getChannelData(0);
                const right = decodedBuffer.getChannelData(1);
                for (let i = 0; i < decodedBuffer.length; i++) {
                    signal[i] = (left[i] + right[i]) / 2;
                }
            }
            
            globalState.signal = signal;
            
            // Determine Bit depth heuristic
            let bitDepth = '16-bit PCM';
            if (file.name.toLowerCase().endsWith('.wav')) {
                bitDepth = '16-bit PCM'; // WAV standard
            } else if (file.name.toLowerCase().endsWith('.mp3')) {
                bitDepth = '24-bit (Compressed MPEG)';
            } else {
                bitDepth = '32-bit Float (Internal)';
            }
            globalState.bitDepth = bitDepth;
            
            hideLoading();
            showNotification(`File decoded successfully: ${file.name}`, 'success');
            
            if (onFileProcessed) {
                onFileProcessed(globalState);
            }
            
        } catch (err) {
            console.error('Audio decoding error', err);
            hideLoading();
            showNotification('Failed to decode audio. Try another file.', 'error');
        }
    };
    
    reader.onerror = () => {
        hideLoading();
        showNotification('Failed to read file.', 'error');
    };
    
    reader.readAsArrayBuffer(file);
}
