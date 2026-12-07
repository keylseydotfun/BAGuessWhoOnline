/**
 * Subpath-safe URL helpers so the app works identically at root (/)
 * and under a reverse-proxied subpath (/ba-guess-who/).
 */

export function getBasePath(): string {
  const pathname = window.location.pathname;
  if (pathname.endsWith('/index.html')) {
    return pathname.slice(0, -'index.html'.length);
  }
  return pathname.endsWith('/') ? pathname : `${pathname}/`;
}

export function assetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  return `./${clean}`;
}

export function apiUrl(endpoint: string): string {
  const clean = endpoint.replace(/^\/+/, '');
  return `${getBasePath()}${clean}`;
}

export function wsUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}${getBasePath()}ws`;
}

export function inviteUrl(roomCode: string): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', roomCode);
  return url.toString();
}

export function getRoomCodeFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('room');
  return code ? code.trim().toUpperCase().slice(0, 8) : null;
}

export function setRoomCodeInUrl(roomCode: string | null): void {
  const url = new URL(window.location.href);
  if (roomCode) {
    url.searchParams.set('room', roomCode);
  } else {
    url.searchParams.delete('room');
  }
  window.history.replaceState({}, '', url.toString());
}
