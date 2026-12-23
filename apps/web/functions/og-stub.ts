export class ImageResponse extends Response {
  constructor() {
    super('OG image not available', { status: 501 })
  }
}
export default ImageResponse
