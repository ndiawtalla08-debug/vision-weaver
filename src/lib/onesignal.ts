declare global {
  interface Window {
    OneSignalDeferred?: Array<(OneSignal: any) => void>
  }
}

let initialized = false
let initializationPromise: Promise<void> | null = null

export function initOneSignal() {
  if (typeof window === 'undefined') return Promise.resolve()
  if (initialized) return Promise.resolve()
  if (initializationPromise) return initializationPromise

  const appId = import.meta.env['VITE_ONESIGNAL_APP_ID']

  if (!appId) {
    console.warn('OneSignal App ID manquant')
    return Promise.resolve()
  }

  initializationPromise = new Promise<void>((resolve, reject) => {
    window.OneSignalDeferred = window.OneSignalDeferred || []

    window.OneSignalDeferred.push(async (OneSignal) => {
      try {
        if (initialized) {
          resolve()
          return
        }

        await OneSignal.init({
          appId,
        })

        initialized = true
        resolve()
      } catch (error) {
        console.error('Erreur initialisation OneSignal:', error)
        reject(error)
      }
    })

    if (!document.getElementById('onesignal-sdk-script')) {
      const script = document.createElement('script')
      script.id = 'onesignal-sdk-script'
      script.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js'
      script.async = true
      document.head.appendChild(script)
    }
  })

  return initializationPromise
}

export async function subscribeToNotifications() {
  try {
    await initOneSignal()

    if (!window.OneSignalDeferred) return

    window.OneSignalDeferred.push(async (OneSignal) => {
      await OneSignal.Notifications.requestPermission()
    })
  } catch (error) {
    console.error('Erreur abonnement notifications:', error)
  }
}