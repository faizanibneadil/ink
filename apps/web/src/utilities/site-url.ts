import config from '@payload-config'

import { INK_URL } from '@/constants'

/** This deployment's own address, without a slash at the end: ink.devslix.com, a Preview's, or localhost. */
export const getSiteUrl = async () => (await config).serverURL || INK_URL
