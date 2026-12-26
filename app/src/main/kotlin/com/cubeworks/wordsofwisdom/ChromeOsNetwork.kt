package com.cubeworks.wordsofwisdom

import java.util.concurrent.TimeUnit

/**
 * ChromeOS runs Android apps behind an internal NAT (100.115.92.x), so the addresses Android
 * reports are not reachable by phones on the Wi-Fi. ChromeOS publishes the Chromebook's real LAN
 * address in a system property and forwards inbound traffic for it to the app.
 *
 * See https://developers.google.com/chromeos/app-development/learn/optimizing-games-networking
 */
internal object ChromeOsNetwork {
    private const val HOST_ADDRESS_PROPERTY = "vendor.arc.net.ipv4.host_address"
    private const val GETPROP_TIMEOUT_MS = 1_000L

    /** The Chromebook's LAN IPv4 address, or null when offline or not on ChromeOS. Blocking; call off-main. */
    fun hostLanIpv4(): String? = runCatching {
        val process = ProcessBuilder("/system/bin/getprop", HOST_ADDRESS_PROPERTY).start()
        try {
            if (!process.waitFor(GETPROP_TIMEOUT_MS, TimeUnit.MILLISECONDS)) return@runCatching null
            parseHostIpv4(process.inputStream.bufferedReader().use { it.readText() })
        } finally {
            process.destroy()
        }
    }.getOrNull()

    /**
     * Accepts any usable unicast IPv4 address. Deliberately not limited to private ranges: school
     * and campus networks can hand Chromebooks public addresses.
     */
    fun parseHostIpv4(raw: String): String? {
        val octets = raw.trim().split('.').map { part ->
            part.takeIf { it.length in 1..3 && it.all { c -> c in '0'..'9' } }?.toInt() ?: return null
        }
        if (octets.size != 4 || octets.any { it > 255 }) return null
        val isUnicast = octets[0] in 1..223 && octets[0] != 127
        val isLinkLocal = octets[0] == 169 && octets[1] == 254
        return if (isUnicast && !isLinkLocal) octets.joinToString(".") else null
    }
}
