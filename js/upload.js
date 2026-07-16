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
    console.log('processFile: starting process for file:', file.name, 'size:', file.size, 'type:', file.type);
    const validTypes = ['audio/wav', 'audio/mpeg', 'audio/ogg', 'audio/mp4', 'audio/x-wav', 'audio/x-m4a', 'audio/m4a'];
    const ext = file.name.split('.').pop().toLowerCase();
    const validExtensions = ['wav', 'mp3', 'ogg', 'm4a'];
    
    if (!validTypes.includes(file.type) && !validExtensions.includes(ext)) {
        console.warn('processFile: invalid file type or extension');
        showNotification('Unsupported format. Please upload WAV, MP3, OGG or M4A.', 'error');
        return;
    }
    
    showLoading(`Decoding ${file.name}...`);
    
    try {
        if (!globalState.audioCtx) {
            console.log('processFile: creating new AudioContext');
            globalState.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        
        console.log('processFile: current AudioContext state is:', globalState.audioCtx.state);
        if (globalState.audioCtx.state === 'suspended') {
            console.log('processFile: AudioContext is suspended, attempting to resume (non-blocking)...');
            globalState.audioCtx.resume().then(() => {
                console.log('processFile: AudioContext resume completed asynchronously. State is:', globalState.audioCtx.state);
            }).catch(e => {
                console.warn('processFile: Async resume warning:', e);
            });
        }
    } catch (e) {
        console.error('processFile: error initializing/resuming AudioContext:', e);
    }
    
    console.log('processFile: creating FileReader');
    const reader = new FileReader();
    reader.onload = async (e) => {
        console.log('processFile: FileReader onload triggered');
        try {
            const arrayBuffer = e.target.result;
            console.log('processFile: arrayBuffer length:', arrayBuffer.byteLength);
            console.log('processFile: calling decodeAudioData');
            
            // Modern decodeAudioData supports promise, older might need callback
            let decodedBuffer;
            try {
                decodedBuffer = await globalState.audioCtx.decodeAudioData(arrayBuffer);
                console.log('processFile: decodeAudioData promise resolved successfully');
            } catch (decodeErr) {
                console.warn('processFile: decodeAudioData promise failed, trying legacy callback syntax:', decodeErr);
                decodedBuffer = await new Promise((resolve, reject) => {
                    globalState.audioCtx.decodeAudioData(arrayBuffer, resolve, reject);
                });
                console.log('processFile: legacy decodeAudioData resolved successfully');
            }
            
            globalState.audioBuffer = decodedBuffer;
            globalState.duration = decodedBuffer.duration;
            globalState.sampleRate = decodedBuffer.sampleRate;
            globalState.channels = decodedBuffer.numberOfChannels;
            globalState.fileName = file.name;
            console.log('processFile: decoded metadata: channels =', globalState.channels, 'sampleRate =', globalState.sampleRate, 'duration =', globalState.duration);
            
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
            console.log('processFile: signal extracted, length:', signal.length);
            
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
                console.log('processFile: calling onFileProcessed callback');
                onFileProcessed(globalState, file);
            }
            
        } catch (err) {
            console.error('processFile: error during decoding/processing:', err);
            hideLoading();
            showNotification('Failed to decode audio. Try another file.', 'error');
        }
    };
    
    reader.onerror = (e) => {
        console.error('processFile: FileReader error:', e);
        hideLoading();
        showNotification('Failed to read file.', 'error');
    };
    
    console.log('processFile: starting readAsArrayBuffer');
    reader.readAsArrayBuffer(file);
}
