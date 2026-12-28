// Everything that differs between hosts comes from environment variables, so
// moving to another host means setting these again and nothing else.
export interface Config {
  databaseUrl: string
  port: number
  /** Header in which the host's proxy puts the visitor's address, such as x-real-ip. Blank when there is no proxy. */
  clientIpHeader: string
  s3: {
    endpoint: string
    region: string
    bucket: string
    accessKeyId: string
    secretAccessKey: string
    forcePathStyle: boolean
  }
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const missing: string[] = []
  const need = (name: string) => {
    const value = env[name]?.trim()
    if (!value) missing.push(name)
    return value ?? ''
  }
  const config: Config = {
    databaseUrl: need('DATABASE_URL'),
    port: Number(env.PORT) || 3000,
    clientIpHeader: env.CLIENT_IP_HEADER?.trim().toLowerCase() ?? '',
    s3: {
      endpoint: need('S3_ENDPOINT'),
      region: env.S3_REGION?.trim() || 'auto',
      bucket: need('S3_BUCKET'),
      accessKeyId: need('S3_ACCESS_KEY_ID'),
      secretAccessKey: need('S3_SECRET_ACCESS_KEY'),
      forcePathStyle: env.S3_FORCE_PATH_STYLE?.trim() === 'true',
    },
  }
  // Names only. Values are never printed.
  if (missing.length) throw new Error(`Set these environment variables first: ${missing.join(', ')}`)
  return config
}
