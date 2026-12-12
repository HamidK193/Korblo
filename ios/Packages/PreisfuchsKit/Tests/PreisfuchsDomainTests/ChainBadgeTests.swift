import Foundation
import PreisfuchsDomain
import Testing

@Suite("Kürzel in Kettenfarbe")
struct ChainBadgeTests {
    @Test("Jede Standardkette hat ein Kürzel, andere Ketten keins")
    func everyStandardChainHasABadge() {
        for chain in Chains.standard {
            let badge = ChainBadge.badge(forChain: chain.id)
            #expect(badge != nil, "\(chain.id)")
            #expect((1...2).contains(badge?.short.count ?? 0), "\(chain.id)")
            #expect((1...6).contains(badge?.label.count ?? 0), "\(chain.id)")
        }
        #expect(ChainBadge.badge(forChain: "globus") == nil)
        #expect(ChainBadge.badge(forChain: "Lidl") == nil)
    }

    @Test("Gleiche Werte wie in der Android-App")
    func sameValuesAsAndroid() {
        #expect(ChainBadge.badge(forChain: "lidl")
            == ChainBadge(short: "Li", label: "Lidl", background: 0x0050AA, foreground: 0xFFF000))
        #expect(ChainBadge.badge(forChain: "aldi")?.label == "ALDI S")
        #expect(ChainBadge.badge(forChain: "aldi_nord")?.short == "AN")
        #expect(ChainBadge.badge(forChain: "kaufland")?.background == 0xFFFFFF)
    }

    @Test("Schrift auf Kettenfarbe mit mindestens 4,5:1 Kontrast")
    func readableContrast() {
        for chain in Chains.standard {
            guard let badge = ChainBadge.badge(forChain: chain.id) else { continue }
            let lighter = max(luminance(badge.background), luminance(badge.foreground))
            let darker = min(luminance(badge.background), luminance(badge.foreground))
            #expect((lighter + 0.05) / (darker + 0.05) >= 4.5, "\(chain.id)")
        }
    }

    /// Relative Leuchtdichte nach WCAG 2.
    private func luminance(_ hex: UInt32) -> Double {
        func linear(_ value: UInt32) -> Double {
            let channel = Double(value & 0xFF) / 255
            return channel <= 0.03928 ? channel / 12.92 : pow((channel + 0.055) / 1.055, 2.4)
        }
        return 0.2126 * linear(hex >> 16) + 0.7152 * linear(hex >> 8) + 0.0722 * linear(hex)
    }
}
