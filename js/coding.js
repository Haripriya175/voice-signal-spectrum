/* Source and Channel Coding Algorithms (Huffman, RLE, Hamming (7,4), CRC-8) */

/**
 * Constructs a Huffman prefix tree and calculates code sizes.
 * @param {Float32Array} signal Voice signal amplitude values
 * @returns {object} Huffman coding analytics
 */
export function runHuffmanCoding(signal) {
    if (!signal || signal.length === 0) {
        return { averageCodeLength: 8, efficiency: 100, originalSize: 0, encodedSize: 0, huffmanCompressionRatio: 1 };
    }
    
    // Step 1: Compute frequencies of 256 discretized levels
    const N = signal.length;
    const freqs = {};
    for (let i = 0; i < N; i++) {
        let val = Math.floor((signal[i] + 1.0) * 127.5);
        if (val < 0) val = 0;
        if (val >= 256) val = 255;
        freqs[val] = (freqs[val] || 0) + 1;
    }
    
    // Step 2: Build Huffman Leaf Nodes
    const leaves = Object.keys(freqs).map(key => ({
        val: key,
        freq: freqs[key],
        left: null,
        right: null
    }));
    
    if (leaves.length === 0) {
        return { averageCodeLength: 8, efficiency: 100, originalSize: 0, encodedSize: 0, huffmanCompressionRatio: 1 };
    }
    
    // Sort leaves
    const queue = [...leaves].sort((a, b) => a.freq - b.freq);
    
    // Step 3: Build Tree
    while (queue.length > 1) {
        const left = queue.shift();
        const right = queue.shift();
        const parent = {
            val: null,
            freq: left.freq + right.freq,
            left,
            right
        };
        queue.push(parent);
        queue.sort((a, b) => a.freq - b.freq);
    }
    
    const root = queue[0];
    const codes = {};
    
    // Step 4: Traverse tree to assign binary prefix codes
    function traverse(node, code) {
        if (!node) return;
        if (node.val !== null) {
            codes[node.val] = code;
            return;
        }
        traverse(node.left, code + '0');
        traverse(node.right, code + '1');
    }
    traverse(root, '');
    
    // Step 5: Evaluate average length and entropy compression ratio
    let averageCodeLength = 0;
    let originalSize = N * 8; // Assuming 8-bit uncompressed representation
    let encodedSize = 0;
    
    Object.keys(freqs).forEach(key => {
        const p = freqs[key] / N;
        const codeLength = (codes[key] || '').length;
        averageCodeLength += p * codeLength;
        encodedSize += freqs[key] * codeLength;
    });
    
    // Estimate source entropy
    let entropy = 0;
    Object.keys(freqs).forEach(key => {
        const p = freqs[key] / N;
        entropy -= p * Math.log2(p);
    });
    
    const efficiency = averageCodeLength > 0 ? (entropy / averageCodeLength) * 100 : 100;
    const ratio = encodedSize > 0 ? originalSize / encodedSize : 1.0;
    
    return {
        codes,
        averageCodeLength,
        efficiency, // η = H(X) / L_avg
        originalSize, // bits
        encodedSize,  // bits
        huffmanCompressionRatio: ratio
    };
}

/**
 * Computes Run Length Encoding (RLE) on 8-bit quantized signal
 */
export function runRLECoding(signal) {
    if (!signal || signal.length === 0) return { originalSize: 0, encodedSize: 0, rleCompressionRatio: 1.0 };
    
    const N = signal.length;
    let rleBlocks = [];
    
    let lastVal = Math.floor((signal[0] + 1.0) * 127.5);
    let runLen = 1;
    
    for (let i = 1; i < N; i++) {
        let val = Math.floor((signal[i] + 1.0) * 127.5);
        if (val === lastVal && runLen < 255) {
            runLen++;
        } else {
            rleBlocks.push({ val: lastVal, len: runLen });
            lastVal = val;
            runLen = 1;
        }
    }
    rleBlocks.push({ val: lastVal, len: runLen });
    
    // RLE stores pairs: (value, repeat_count). Assuming 8-bit value + 8-bit repeat count = 16 bits per run
    const originalSize = N * 8;
    const encodedSize = rleBlocks.length * 16;
    const ratio = encodedSize > 0 ? originalSize / encodedSize : 1.0;
    
    return {
        originalSize,
        encodedSize,
        rleCompressionRatio: ratio
    };
}

/**
 * Implements Hamming (7,4) Channel coding matrix
 * Parity bits mapping:
 * p1 = d1 ⊕ d2 ⊕ d4
 * p2 = d1 ⊕ d3 ⊕ d4
 * p3 = d2 ⊕ d3 ⊕ d4
 */
export function encodeHamming74(bits4) {
    if (bits4.length !== 4) return [0, 0, 0, 0, 0, 0, 0];
    const d = bits4.map(b => b ? 1 : 0);
    
    const p1 = d[0] ^ d[1] ^ d[3];
    const p2 = d[0] ^ d[2] ^ d[3];
    const p3 = d[1] ^ d[2] ^ d[3];
    
    // Hamming 7-bit codeword: [p1, p2, d1, p3, d2, d3, d4]
    return [p1, p2, d[0], p3, d[1], d[2], d[3]];
}

export function decodeHamming74(codeword) {
    const c = codeword.map(b => b ? 1 : 0);
    
    // Calculate syndromes
    const s1 = c[0] ^ c[2] ^ c[4] ^ c[6]; // p1 ⊕ d1 ⊕ d2 ⊕ d4
    const s2 = c[1] ^ c[2] ^ c[5] ^ c[6]; // p2 ⊕ d1 ⊕ d3 ⊕ d4
    const s3 = c[3] ^ c[4] ^ c[5] ^ c[6]; // p3 ⊕ d2 ⊕ d3 ⊕ d4
    
    const errorBitIndex = s1 + (s2 * 2) + (s3 * 4); // 0 means no error
    let errorDetected = errorBitIndex > 0;
    let correctedCodeword = [...c];
    
    if (errorDetected && errorBitIndex <= 7) {
        // Correct single bit flip (1-indexed matching syndrome index)
        const flipIdx = errorBitIndex - 1;
        correctedCodeword[flipIdx] = correctedCodeword[flipIdx] ^ 1;
    }
    
    // Extract corrected 4 data bits: [d1, d2, d3, d4] = indices [2, 4, 5, 6]
    const decodedBits = [
        correctedCodeword[2],
        correctedCodeword[4],
        correctedCodeword[5],
        correctedCodeword[6]
    ];
    
    return {
        errorDetected,
        errorPosition: errorDetected ? errorBitIndex : -1,
        decodedBits,
        correctedCodeword
    };
}

/**
 * Computes CRC-8 (polynomial x^8 + x^2 + x + 1, generator 0x07)
 */
export function calculateCRC8(dataArray) {
    let crc = 0x00;
    for (let i = 0; i < dataArray.length; i++) {
        crc ^= dataArray[i];
        for (let j = 0; j < 8; j++) {
            if (crc & 0x80) {
                crc = (crc << 1) ^ 0x07;
            } else {
                crc = (crc << 1);
            }
        }
    }
    return (crc & 0xFF);
}
