/* Information Theory Calculations and Analytics */

/**
 * Calculates Shannon Entropy H(X) of the audio signal.
 * Discretizes the float amplitudes into 256 bins (representing 8-bit uniform quantization).
 * @param {Float32Array} signal Raw PCM signal amplitudes in range [-1.0, 1.0]
 * @returns {object} { entropy: number, maxEntropy: number, redundancy: number, averageInfo: number }
 */
export function calculateEntropy(signal) {
    if (!signal || signal.length === 0) {
        return { entropy: 0, maxEntropy: 8, redundancy: 0, averageInfo: 0 };
    }
    
    const N = signal.length;
    const numBins = 256;
    const histogram = new Int32Array(numBins).fill(0);
    
    // Bin the signal into 256 uniform quantizer levels
    for (let i = 0; i < N; i++) {
        // Map range [-1.0, 1.0] to integer [0, 255]
        let val = Math.floor((signal[i] + 1.0) * 127.5);
        if (val < 0) val = 0;
        if (val >= numBins) val = numBins - 1;
        histogram[val]++;
    }
    
    // Calculate probabilities and Shannon Entropy
    let entropy = 0;
    for (let j = 0; j < numBins; j++) {
        if (histogram[j] > 0) {
            const p = histogram[j] / N;
            entropy -= p * Math.log2(p);
        }
    }
    
    const maxEntropy = Math.log2(numBins); // For 256 levels, max entropy is 8 bits
    const redundancy = maxEntropy > 0 ? (1 - (entropy / maxEntropy)) : 0;
    
    return {
        entropy, // in bits/sample
        maxEntropy,
        redundancy, // as fraction (0.0 to 1.0)
        averageInfo: entropy // in bits (same as entropy per sample in memoryless source)
    };
}

/**
 * Calculates Shannon Channel Capacity (Shannon-Hartley Theorem)
 * C = B * log2(1 + S/N)
 * @param {number} bandwidth Channel bandwidth in Hz (FU - FL)
 * @param {number} snrDb Signal-to-Noise Ratio in dB
 * @returns {number} Channel Capacity in bits per second (bps)
 */
export function calculateShannonCapacity(bandwidth, snrDb) {
    // Limit bounds
    if (bandwidth <= 0) return 0;
    
    // Convert SNR from dB to linear ratio: S/N = 10^(SNR_dB / 10)
    const snrLinear = Math.pow(10, Math.max(0, snrDb) / 10);
    
    // Shannon formula
    const capacity = bandwidth * Math.log2(1 + snrLinear);
    return capacity; // bits/second
}

/**
 * Calculates Nyquist Maximum Bit Rate for noiseless channel
 * Bit Rate = 2 * B * log2(M)
 * @param {number} bandwidth Channel bandwidth in Hz
 * @param {number} levels Signaling levels (typically M = 2^bitDepth)
 * @returns {number} Max Bit Rate in bits per second (bps)
 */
export function calculateNyquistBitRate(bandwidth, levels) {
    if (bandwidth <= 0 || levels <= 1) return 0;
    return 2 * bandwidth * Math.log2(levels);
}

/**
 * Performs Pulse Code Modulation (PCM) Encoding Analytics
 * @param {number} sampleRate Sampling Frequency fs
 * @param {string|number} bitDepth Bit Depth (e.g., "16-bit PCM" or 16)
 * @param {number} channels Channels (Mono = 1, Stereo = 2)
 * @param {number} duration Duration in seconds
 * @returns {object} PCM metrics
 */
export function analyzePCMEncoding(sampleRate, bitDepth, channels, duration) {
    const bits = parseInt(bitDepth) || 16;
    const levels = Math.pow(2, bits);
    const uncompressedBitRate = sampleRate * bits * channels; // bits/sec
    const totalBits = uncompressedBitRate * duration;
    
    return {
        levels,
        uncompressedBitRate, // bps
        totalBits,
        nyquistSamplingFreq: sampleRate / 2 // Nyquist boundary limit in Hz
    };
}

/**
 * Evaluates the Overall Communication Efficiency
 * @param {object} itStats Complete computed Information Theory stats object
 * @returns {object} { grade: string, score: number, description: string }
 */
export function evaluateCommunicationEfficiency(itStats) {
    const capacity = itStats.shannonCapacity;
    const dataRate = itStats.pcm.uncompressedBitRate;
    
    // If channel capacity is less than the source data rate, transmission incurs error unless compressed
    // Ideal communication efficiency is when actual rate is below shannon limit but matches bandwidth utilization
    const utilRatio = itStats.bandwidthUtilization / 100;
    const compressionRatio = itStats.coding.huffmanCompressionRatio || 1.0;
    
    // Score out of 100 based on coding efficiency, redundancy control, and utilization
    let score = 0;
    
    // Coding efficiency contribution: 40%
    score += (itStats.coding.efficiency || 75.0) * 0.40;
    
    // Redundancy control contribution: 30% (lower redundancy is higher information transmission)
    const redundancyScore = (1 - itStats.redundancy) * 100;
    score += redundancyScore * 0.30;
    
    // Bandwidth utilization contribution: 30% (moderate target of 70% is optimal for channels)
    const utilScore = Math.max(0, 100 - Math.abs(itStats.bandwidthUtilization - 75) * 2);
    score += utilScore * 0.30;
    
    score = Math.round(Math.max(0, Math.min(100, score)));
    
    let grade = 'Fair';
    let description = '';
    
    if (score >= 80) {
        grade = 'Excellent';
        description = 'High coding efficiency and optimal bandwidth usage. The channel easily supports this signal.';
    } else if (score >= 60) {
        grade = 'Good';
        description = 'Stable transmission parameters. Source entropy fits comfortably inside Shannon capacity.';
    } else if (score >= 40) {
        grade = 'Fair';
        description = 'High redundancy levels observed. Compression recommended to protect channel bandwidth.';
    } else {
        grade = 'Poor';
        description = 'Extreme bandwidth mismatch or low coding efficiency. Risk of high bit errors.';
    }
    
    return { score, grade, description };
}
