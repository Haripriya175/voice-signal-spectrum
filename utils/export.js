/* Export Utilities: PNG, SVG, PDF print triggers */

/**
 * Downloads a canvas element as a PNG image.
 */
export function exportCanvasToPNG(canvas, fileName = 'chart_export.png') {
    if (!canvas) return;
    
    // Create temporary link element
    const link = document.createElement('a');
    link.download = fileName;
    link.href = canvas.toDataURL('image/png');
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

/**
 * Basic SVG exporter. Creates an SVG file wrapper from chart dataset points.
 */
export function exportDataToSVG(dataArray, width = 800, height = 400, strokeColor = '#0088ff') {
    const len = dataArray.length;
    if (len === 0) return '';
    
    // Find min and max
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < len; i++) {
        if (dataArray[i] < min) min = dataArray[i];
        if (dataArray[i] > max) max = dataArray[i];
    }
    
    const range = max - min || 1.0;
    
    // Build path points
    let points = '';
    const dx = width / len;
    
    for (let i = 0; i < len; i++) {
        const x = i * dx;
        // Normalize y to height
        const y = height - ((dataArray[i] - min) / range) * height;
        points += `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)} `;
    }
    
    const svgContent = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#070d19" />
  <path d="${points}" fill="none" stroke="${strokeColor}" stroke-width="2" />
</svg>`;

    const blob = new Blob([svgContent], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement('a');
    link.download = 'chart_vector.svg';
    link.href = url;
    document.body.appendChild(link);
    link.click();
    
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

/**
 * Triggers document print-to-PDF.
 */
export function triggerPDFReport() {
    window.print();
}
