import webPackage from '../../products/jbrowse-web/package.json'

export const currentVersion = `v${webPackage.version}`
export const isPrerelease = webPackage.version.includes('-')
export const lastStableVersion = 'v4.3.1'
