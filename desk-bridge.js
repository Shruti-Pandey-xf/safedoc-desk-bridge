// Deployed to https://xfanatical.com/safe-doc/desk-bridge.html — see
// README.md in this folder for why this page needs to exist and how to
// deploy it.
//
// The ChromeOS Desk Connector system extension only accepts callers whose
// origin is listed in the DeskAPIThirdPartyAllowlist admin policy, and
// that policy only accepts web origins, not chrome-extension:// origins.
// Safe Doc embeds this page inside a hidden offscreen document
// (static/pages/desk-bridge-offscreen.html in the main repo) and relays
// Desk API commands/events to and from it via postMessage.
(() => {
  const DESK_CONNECTOR_ID = 'kflgdebkpepnpjobkdfeeipcjdahoomc'

  const params = new URLSearchParams(window.location.search)
  // The offscreen document passes its own chrome-extension:// origin as a
  // query param so replies can be targeted precisely instead of using '*'.
  const parentOrigin = params.get('parentOrigin') || '*'

  const postToParent = (message) => {
    if (window.parent === window) return // not embedded, nothing to talk to
    window.parent.postMessage(message, parentOrigin)
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent) return
    const { data } = event
    if (!data || data.type !== 'DESK_API_REQUEST') return

    chrome.runtime.sendMessage(
      DESK_CONNECTOR_ID,
      { messageType: data.messageType, operands: data.operands || {} },
      (response) => {
        postToParent({
          type: 'DESK_API_RESPONSE',
          requestId: data.requestId,
          response: chrome.runtime.lastError
            ? { errorMessage: chrome.runtime.lastError.message }
            : response,
        })
      },
    )
  })

  // Long-lived port for DeskAdded / DeskRemoved / DeskSwitched events.
  let port = null

  const connectEventPort = () => {
    try {
      port = chrome.runtime.connect(DESK_CONNECTOR_ID)
      port.onMessage.addListener((event) => {
        if (!event || !event.eventName) return
        postToParent({ type: 'DESK_API_EVENT', eventName: event.eventName, data: event.data })
      })
      port.onDisconnect.addListener(() => {
        port = null
        setTimeout(connectEventPort, 5000)
      })
    } catch (e) {
      setTimeout(connectEventPort, 5000)
    }
  }

  connectEventPort()
})()
