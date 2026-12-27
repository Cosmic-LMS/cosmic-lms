/**
 * Transforms video URL into embed format for correct embedding
 * Supports Vimeo and YouTube
 */
export function getEmbedUrl(url: string): string {
  if (!url) return url;
  
  // Vimeo: transform vimeo.com/123456 to player.vimeo.com/video/123456
  const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeoMatch && vimeoMatch[1]) {
    // Add parameters for better compatibility
    return `https://player.vimeo.com/video/${vimeoMatch[1]}?dnt=1&app_id=122963`;
  }
  
  // YouTube: transform youtube.com/watch?v=xxx to youtube.com/embed/xxx
  const youtubeMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]+)/);
  if (youtubeMatch && youtubeMatch[1]) {
    return `https://www.youtube.com/embed/${youtubeMatch[1]}`;
  }
  
  // If URL is already in embed format or unknown format - return as is
  return url;
}
