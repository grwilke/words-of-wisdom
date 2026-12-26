package com.cubeworks.wordsofwisdom

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class ChromeOsNetworkTest {

    @Test
    fun parsesGetpropOutputIncludingPublicCampusAddresses() {
        assertEquals("192.168.86.42", ChromeOsNetwork.parseHostIpv4("192.168.86.42\n"))
        assertEquals("10.0.0.7", ChromeOsNetwork.parseHostIpv4(" 10.0.0.7 "))
        assertEquals("128.32.10.5", ChromeOsNetwork.parseHostIpv4("128.32.10.5\n"))
    }

    @Test
    fun rejectsUnsetOrUnusableValues() {
        listOf(
            "", "\n", "0.0.0.0", "127.0.0.1", "169.254.1.2", "224.0.0.1", "255.255.255.255",
            "192.168.1", "192.168.1.2.3", "192.168.1.256", "192.168.1.x", "192.168..1", "fe80::1",
        ).forEach { assertNull("expected null for '$it'", ChromeOsNetwork.parseHostIpv4(it)) }
    }

    @Test
    fun joinAddressPrefersChromebookLanAddressOverAndroidReportedOne() {
        val path = "src/main/kotlin/com/cubeworks/wordsofwisdom/NetworkUtils.kt"
        val source = listOf(File(path), File("app/$path")).first { it.exists() }.readText()
        val body = source.substringAfter("fun currentLanAddress(context: Context): Inet4Address? =").substringBefore("private fun activeNetworkAddresses(")
        val chromeOs = body.indexOf("ChromeOsNetwork.hostLanIpv4()")
        assertTrue(chromeOs >= 0 && chromeOs < body.indexOf("activeNetworkAddresses(context)"))
    }
}
