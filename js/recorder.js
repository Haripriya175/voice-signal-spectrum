/* Voice Acquisition: Recorder management and playback deck */

import { globalState, saveHistoryToStorage, formatTime } from './app.js';
import { showNotification } from './ui.js';

let stream = null;
let liveInterval = null;
let recordStartTime = 0;
let liveAnimFrame = null;
let liveAnalyser = null;

export function initRecorderTab() {
    const btnRecord = document.getElementById('rec-page-record');
    const btnPause = document.getElementById('rec-page-pause');
    const listContainer = document.getElementById('rec-history-list');
    
    if (btnRecord) {
        btnRecord.addEventListener('click', toggleRecordingState);
    }
    if (btnPause) {
        btnPause.addEventListener('click', togglePauseState);
    }
    
    renderHistoryUI();
    window.addEventListener('historyupdated', renderHistoryUI);
}

async function toggleRecordingState() {
    const btnRecord = document.getElementById('rec-page-record');
    const overlay = document.getElementById('rec-page-overlay');
    const btnPause = document.getElementById('rec-page-pause');
    
    if (!globalState.mediaRecorder || globalState.mediaRecorder.state === 'inactive') {
        // Start recording
        try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            
            if (!globalState.audioCtx) {
                globalState.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            }
            if (globalState.audioCtx.state === 'suspended') {
                await globalState.audioCtx.resume();
            }
            
            const source = globalState.audioCtx.createMediaStreamSource(stream);
            liveAnalyser = globalState.audioCtx.createAnalyser();
            liveAnalyser.fftSize = 512;
            source.connect(liveAnalyser);
            
            globalState.recordedChunks = [];
            globalState.mediaRecorder = new MediaRecorder(stream);
            
            globalState.mediaRecorder.ondataavailable = (e) => {
                if (e.data.size > 0) {
                    globalState.recordedChunks.push(e.data);
                }
            };
            
            globalState.mediaRecorder.onstop = async () => {
                const blob = new Blob(globalState.recordedChunks, { type: 'audio/wav' });
                const recordingId = Date.now();
                const recordingName = `Voice Capture #${globalState.recordingHistory.length + 1}`;
                
                // Read blob as ArrayBuffer to save metadata details
                const duration = (Date.now() - recordStartTime) / 1000;
                const sizeBytes = blob.size;
                
                // Convert blob to base64 for history storage if it fits, or objectUrl for current session
                // For a robust offline app, we save metadata, and keep object URL active, or convert to indexDB
                // To keep it simple, we store URL/base64 details or just store locally.
                const reader = new FileReader();
                reader.onloadend = () => {
                    const item = {
                        id: recordingId,
                        name: recordingName,
                        duration: duration,
                        size: sizeBytes,
                        sampleRate: globalState.audioCtx.sampleRate,
                        date: new Date().toLocaleString(),
                        audioData: reader.result // Base64 string
                    };
                    saveHistoryToStorage(item);
                };
                reader.readAsDataURL(blob);
                
                stream.getTracks().forEach(track => track.stop());
                showNotification('Recording saved successfully!', 'success');
            };
            
            globalState.mediaRecorder.start(100);
            recordStartTime = Date.now();
            
            // UI Adjustments
            btnRecord.innerHTML = `<svg width="18" height="18" fill="currentColor" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg> Stop Recording`;
            btnRecord.classList.add('btn-recording');
            overlay.style.display = 'block';
            btnPause.style.display = 'inline-flex';
            
            liveInterval = setInterval(updateLiveTimer, 50);
            drawLiveWaveform();
            
            showNotification('Recording started.', 'info');
        } catch (err) {
            console.error('Mic access error', err);
            showNotification('Could not access microphone.', 'error');
        }
    } else {
        // Stop recording
        stopRecording();
    }
}

function stopRecording() {
    const btnRecord = document.getElementById('rec-page-record');
    const overlay = document.getElementById('rec-page-overlay');
    const btnPause = document.getElementById('rec-page-pause');
    
    if (globalState.mediaRecorder && globalState.mediaRecorder.state !== 'inactive') {
        globalState.mediaRecorder.stop();
    }
    
    clearInterval(liveInterval);
    cancelAnimationFrame(liveAnimFrame);
    
    btnRecord.innerHTML = `<svg width="18" height="18" fill="currentColor" viewBox="0 0 24 24"><path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z"/></svg> Record Voice`;
    btnRecord.classList.remove('btn-recording');
    overlay.style.display = 'none';
    btnPause.style.display = 'none';
    btnPause.innerHTML = `Pause`;
}

function togglePauseState() {
    const btnPause = document.getElementById('rec-page-pause');
    if (!globalState.mediaRecorder) return;
    
    if (globalState.mediaRecorder.state === 'recording') {
        globalState.mediaRecorder.pause();
        btnPause.innerHTML = `Resume`;
        clearInterval(liveInterval);
        showNotification('Recording paused.', 'info');
    } else if (globalState.mediaRecorder.state === 'paused') {
        globalState.mediaRecorder.resume();
        btnPause.innerHTML = `Pause`;
        liveInterval = setInterval(updateLiveTimer, 50);
        showNotification('Recording resumed.', 'info');
    }
}

function updateLiveTimer() {
    const timerVal = document.getElementById('rec-page-timer');
    if (!timerVal) return;
    
    const diff = Date.now() - recordStartTime;
    const sec = Math.floor(diff / 1000);
    const ms = Math.floor((diff % 1000) / 100);
    timerVal.textContent = `00:${sec.toString().padStart(2, '0')}.${ms}`;
}

function drawLiveWaveform() {
    const canvas = document.getElementById('rec-page-wave');
    if (!canvas || !liveAnalyser) return;
    
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    
    liveAnimFrame = requestAnimationFrame(drawLiveWaveform);
    
    const len = liveAnalyser.frequencyBinCount;
    const data = new Uint8Array(len);
    liveAnalyser.getByteTimeDomainData(data);
    
    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#00e5ff';
    ctx.beginPath();
    
    const sliceWidth = W / len;
    let x = 0;
    
    for (let i = 0; i < len; i++) {
        const v = data[i] / 128.0;
        const y = (v * H) / 2;
        
        if (i === 0) {
            ctx.moveTo(x, y);
        } else {
            ctx.lineTo(x, y);
        }
        x += sliceWidth;
    }
    
    ctx.lineTo(W, H / 2);
    ctx.stroke();
}

function renderHistoryUI() {
    const listContainer = document.getElementById('rec-history-list');
    if (!listContainer) return;
    
    if (globalState.recordingHistory.length === 0) {
        listContainer.innerHTML = `<div style="text-align: center; color: var(--text-dim); padding: 30px;">No recordings in history yet.</div>`;
        return;
    }
    
    listContainer.innerHTML = '';
    globalState.recordingHistory.forEach(item => {
        const card = document.createElement('div');
        card.className = 'glass-card';
        card.style = 'padding: 16px; margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap;';
        card.innerHTML = `
            <div>
                <h4 style="font-weight:600; color:var(--white);" id="name-label-${item.id}">${item.name}</h4>
                <div style="font-size:0.8rem; color:var(--text-muted); margin-top:4px;">
                    <span>${item.date}</span> · 
                    <span>${item.duration.toFixed(1)}s</span> · 
                    <span>${(item.size / 1024).toFixed(1)} KB</span>
                </div>
            </div>
            <div style="display:flex; gap:8px;">
                <button class="chart-toggle-btn active" id="play-btn-${item.id}">Play</button>
                <button class="chart-toggle-btn" id="analyze-btn-${item.id}">Analyze</button>
                <button class="chart-toggle-btn" id="rename-btn-${item.id}">Rename</button>
                <button class="chart-toggle-btn" style="color:var(--error); border-color:rgba(255,71,102,0.2);" id="delete-btn-${item.id}">Delete</button>
            </div>
        `;
        
        listContainer.appendChild(card);
        
        // Add events
        document.getElementById(`play-btn-${item.id}`).addEventListener('click', () => playItem(item));
        document.getElementById(`analyze-btn-${item.id}`).addEventListener('click', () => loadToAnalyze(item));
        document.getElementById(`rename-btn-${item.id}`).addEventListener('click', () => renameItem(item));
        document.getElementById(`delete-btn-${item.id}`).addEventListener('click', () => deleteItem(item.id));
    });
}

// Playback item
let audioNode = null;
function playItem(item) {
    if (!globalState.audioCtx) {
        globalState.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    
    // Stop previous playback if playing
    if (audioNode) {
        try { audioNode.stop(); } catch(e){}
    }
    
    fetch(item.audioData)
        .then(res => res.arrayBuffer())
        .then(buf => globalState.audioCtx.decodeAudioData(buf))
        .then(decodedBuf => {
            audioNode = globalState.audioCtx.createBufferSource();
            audioNode.buffer = decodedBuf;
            audioNode.connect(globalState.audioCtx.destination);
            audioNode.start();
            showNotification(`Playing: ${item.name}`, 'success');
        })
        .catch(err => {
            console.error(err);
            showNotification('Error playing audio.', 'error');
        });
}

function loadToAnalyze(item) {
    fetch(item.audioData)
        .then(res => res.arrayBuffer())
        .then(async buf => {
            // Save array buffer globally and navigate to DSP page
            sessionStorage.setItem('analyze_buffer_cache', item.audioData);
            sessionStorage.setItem('analyze_buffer_name', item.name);
            window.location.href = 'dsp-analysis.html';
        })
        .catch(err => {
            console.error(err);
            showNotification('Failed to load buffer for analysis.', 'error');
        });
}

function renameItem(item) {
    const newName = prompt('Enter a new name for the recording:', item.name);
    if (!newName) return;
    
    globalState.recordingHistory = globalState.recordingHistory.map(entry => {
        if (entry.id === item.id) {
            entry.name = newName;
        }
        return entry;
    });
    
    localStorage.setItem('voice_analyzer_history', JSON.stringify(globalState.recordingHistory));
    renderHistoryUI();
    showNotification('Recording renamed.', 'success');
}

function deleteItem(id) {
    if (!confirm('Are you sure you want to delete this recording?')) return;
    
    globalState.recordingHistory = globalState.recordingHistory.filter(entry => entry.id !== id);
    localStorage.setItem('voice_analyzer_history', JSON.stringify(globalState.recordingHistory));
    renderHistoryUI();
    showNotification('Recording deleted.', 'success');
}
