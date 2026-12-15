import { getRegion, getRegionBaseUrl, type Region } from '@storyblok/region-helper'

export type { Region }

/**
 * Where to send OAuth requests. Verified against
 * https://www.storyblok.com/docs/plugins/oauth-authorization-flow and the
 * official @storyblok/app-extension-auth 2.2.4 source:
 *
 * - authorize: always https://app.storyblok.com/oauth/authorize. The space,
 *   and so the region, is unknown until the callback.
 * - token and user_info: on the regional API host of the space, e.g.
 *   EU https://api.storyblok.com/oauth/token, US https://api-us.storyblok.com/oauth/token.
 */
export interface OAuthEndpoints {
  authorizeUrl: string
  tokenUrl(region: Region): string
  userInfoUrl(region: Region): string
}

/**
 * @param originOverride local stand-in auth server (dev/test only, refused in
 *   production by env.ts). When set, every OAuth URL points there instead.
 */
export function oauthEndpoints(originOverride?: string): OAuthEndpoints {
  if (originOverride) {
    return {
      authorizeUrl: `${originOverride}/oauth/authorize`,
      tokenUrl: () => `${originOverride}/oauth/token`,
      userInfoUrl: () => `${originOverride}/oauth/user_info`,
    }
  }
  return {
    authorizeUrl: 'https://app.storyblok.com/oauth/authorize',
    tokenUrl: (region) => `${getRegionBaseUrl(region)}/oauth/token`,
    userInfoUrl: (region) => `${getRegionBaseUrl(region)}/oauth/user_info`,
  }
}

/**
 * The region of a space, from its id (official @storyblok/region-helper).
 * Older ids use ranges (EU below 1,000,000, US below 2,000,000, ...); newer,
 * 49+ bit ids encode the region in bits 48 to 52. China shares the EU range
 * and is not supported by this app.
 */
export function regionOfSpace(spaceId: number): Region | undefined {
  const region = getRegion(spaceId)
  return region === 'cn' ? undefined : region
}
