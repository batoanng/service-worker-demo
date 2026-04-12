function normaliseBasePath(basePath: string | undefined): string {
  if (!basePath) {
    return '';
  }

  const withLeadingSlash = basePath.startsWith('/') ? basePath : `/${basePath}`;

  return withLeadingSlash === '/' ? '' : withLeadingSlash.replace(/\/+$/, '');
}

export const publicBasePath = normaliseBasePath(process.env.NEXT_PUBLIC_BASE_PATH);

export function withBasePath(path: string, basePath = publicBasePath): string {
  if (path === '/') {
    return basePath ? `${basePath}/` : '/';
  }

  const normalisedPath = path.startsWith('/') ? path : `/${path}`;

  return `${basePath}${normalisedPath}`;
}

export function withoutBasePath(path: string, basePath = publicBasePath): string {
  if (!basePath || !path.startsWith(basePath)) {
    return path;
  }

  const strippedPath = path.slice(basePath.length);

  return strippedPath || '/';
}
