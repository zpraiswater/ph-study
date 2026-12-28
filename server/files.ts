// The image bucket, through the standard S3 interface. Works with any S3 service.
import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import type { Config } from './config'
import type { Database } from './database'

const keyFor = (id: string) => `images/${id}`

export class Files {
  private readonly client: S3Client
  private readonly bucket: string

  constructor(config: Config['s3']) {
    this.bucket = config.bucket
    this.client = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      forcePathStyle: config.forcePathStyle,
      credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
      // Checksums that only Amazon supports would make other services refuse the request.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
      requestHandler: { connectionTimeout: 5_000, requestTimeout: 30_000 },
    })
  }

  async put(id: string, body: Uint8Array, type: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: keyFor(id), Body: body, ContentType: type }),
    )
  }

  /** The file, or null when the bucket does not have it. */
  async get(id: string): Promise<Uint8Array | null> {
    try {
      const found = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: keyFor(id) }))
      return (await found.Body?.transformToByteArray()) ?? null
    } catch (error) {
      if (error instanceof NoSuchKey) return null
      throw error
    }
  }

  async remove(id: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: keyFor(id) }))
  }

  /** Erases files whose image is gone. One that fails stays on the list for next time. */
  async sweep(db: Database): Promise<void> {
    const { rows } = await db.query<{ id: string }>('select id from files_to_delete limit 5000')
    const waiting = rows.map((row) => row.id)
    await Promise.all(
      Array.from({ length: 8 }, async () => {
        for (let id = waiting.pop(); id; id = waiting.pop()) {
          try {
            await this.remove(id)
            await db.query('delete from files_to_delete where id = $1', [id])
          } catch (error) {
            console.error('An image file could not be erased and will be tried again:', (error as Error).name)
          }
        }
      }),
    )
  }
}
