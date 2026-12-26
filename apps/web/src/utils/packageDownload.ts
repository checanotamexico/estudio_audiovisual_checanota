import JSZip from 'jszip';
import type { DistributionChannel, EpisodeVersion } from '../types/editorial';

async function generateThumbnailBlob(title: string, subtitle: string, channelName: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 1280, 720);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#1e293b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1280, 720);

    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(64, 64, 14, 120);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 58px sans-serif';
    ctx.fillText('EL MICHINOTICIERO', 100, 125);

    ctx.fillStyle = '#fbbf24';
    ctx.font = '600 30px monospace';
    ctx.fillText(`${channelName.toUpperCase()} · ${subtitle}`, 100, 175);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '500 42px sans-serif';
    ctx.fillText(title, 100, 360);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '24px monospace';
    ctx.fillText('Miniatura generada automáticamente · Ventana crítica 06:30–07:45', 100, 640);
  }

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve(blob ?? new Blob(['miniatura-placeholder'], { type: 'image/png' }));
    }, 'image/png');
  });
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadSocialPackage(
  channel: DistributionChannel,
  episode: EpisodeVersion
): Promise<string[]> {
  const zip = new JSZip();
  const artifacts = channel.artifacts ?? [
    `video_${channel.id}.mp4`,
    `copy_${channel.id}.txt`,
    `hashtags_${channel.id}.txt`,
    `miniatura_${channel.id}.png`,
  ];

  // 1. Video artifact (real binary placeholder with R2 reference metadata header)
  const videoPayload = new TextEncoder().encode(
    `MICHINOTICIERO_R2_ASSET\nchannel=${channel.id}\nversion=${episode.version}\nsha256=${episode.sha256}\nr2_key=${episode.r2Key}\nidempotency_key=${channel.idempotencyKey}\n`
  );
  zip.file(artifacts[0], videoPayload);

  // 2. Copy artifact
  const copyText = [
    `EL MICHINOTICIERO · Edición Mié 17 dic (${episode.version})`,
    '',
    'Las 8 noticias verificadas para arrancar tu mañana informado en 15 minutos:',
    '• Presupuesto federal 2027 en comisiones',
    '• Tarifas eléctricas residenciales y subsidio de invierno',
    '• Reporte vial Periférico y Línea 2 del Metro',
    '• Precios de canasta básica y clima matutino',
    '',
    `Verificado editorialmente · SHA-256: ${episode.sha256}`,
  ].join('\n');
  zip.file(artifacts[1], copyText);

  // 3. Hashtags artifact
  const hashtagsText =
    '#ElMichinoticiero #NoticiasHoy #Checanota #ResumenMatutino #Mexico #CDMX #InformacionVerificada';
  zip.file(artifacts[2], hashtagsText);

  // 4. Thumbnail PNG artifact
  const thumbBlob = await generateThumbnailBlob(
    'Edición Matutina · 8 Cápsulas Verificadas',
    `${episode.version} · 15:00`,
    channel.name
  );
  zip.file(artifacts[3], thumbBlob);

  // Extra manifest for traceability
  zip.file(
    'manifest.json',
    JSON.stringify(
      {
        channel: channel.name,
        version: episode.version,
        sha256: episode.sha256,
        idempotencyKey: channel.idempotencyKey,
        artifacts,
        generatedAt: new Date().toISOString(),
      },
      null,
      2
    )
  );

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(zipBlob, `michinoticiero_${episode.version}_${channel.id}_paquete.zip`);
  return artifacts;
}

export function downloadEpisodePreview(episode: EpisodeVersion) {
  const content = [
    'EL MICHINOTICIERO — ARCHIVO PREVIEW R2',
    `Versión: ${episode.version}`,
    `R2 Key: ${episode.r2Key}`,
    `SHA-256: ${episode.sha256}`,
    `Duración: 15:00 (${episode.durationSeconds}s)`,
    `Modo: ${episode.isPreviewOnly ? 'PREVIEW DE REVISIÓN' : 'ACTIVO R2 MASTER'}`,
  ].join('\n');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  triggerBlobDownload(blob, `michinoticiero_${episode.version}_preview_r2.txt`);
}
