import { getLocalSubnet } from '../utils/scanner'

export default defineEventHandler((event) => {
  const configured = (useRuntimeConfig(event).subnetPrefix as string)?.trim() || null
  return {
    subnet: configured ?? getLocalSubnet(),
    fixed:  !!configured
  }
})
