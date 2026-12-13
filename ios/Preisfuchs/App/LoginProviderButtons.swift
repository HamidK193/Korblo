import AuthenticationServices
import SwiftUI

/// Höhe der drei Anmeldeknöpfe (Apple, Google, E-Mail), damit sie gleich groß untereinander stehen.
enum LoginButtonMetrics {
    static let height: CGFloat = 50
}

/// Knopf für einen Anmeldeweg (Google, E-Mail): gleiche Höhe und Form wie „Mit Apple fortfahren“,
/// hell mit Rand wie Googles neutraler Anmeldeknopf.
struct LoginProviderButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .korbloText(17, .semibold, relativeTo: .body)
            .foregroundStyle(AppColors.ink)
            .padding(.horizontal, Metrics.Inset.buttonH)
            .frame(maxWidth: .infinity, minHeight: LoginButtonMetrics.height)
            .background(configuration.isPressed ? AppColors.tile : AppColors.card, in: Capsule())
            .overlay { Capsule().strokeBorder(AppColors.border, lineWidth: 1) }
            .contentShape(Capsule())
    }
}

/// Das „G“ von Google für „Mit Google fortfahren“, in Googles Farben (SVG wie `GoogleLogo` in der Android-App,
/// mobile/src/components/brand-logos.tsx; Raster 48 × 48).
struct GoogleLogo: View {
    var size: CGFloat = 20

    var body: some View {
        ZStack {
            GoogleLogoPart(d: "M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z")
                .fill(googleRed)
            GoogleLogoPart(d: "M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z")
                .fill(googleBlue)
            GoogleLogoPart(d: "M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z")
                .fill(googleYellow)
            GoogleLogoPart(d: "M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z")
                .fill(googleGreen)
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

// Googles Farben für das „G“ (#EA4335, #4285F4, #FBBC05, #34A853).
private let googleRed = Color(red: 234.0 / 255, green: 67.0 / 255, blue: 53.0 / 255)
private let googleBlue = Color(red: 66.0 / 255, green: 133.0 / 255, blue: 244.0 / 255)
private let googleYellow = Color(red: 251.0 / 255, green: 188.0 / 255, blue: 5.0 / 255)
private let googleGreen = Color(red: 52.0 / 255, green: 168.0 / 255, blue: 83.0 / 255)

private struct GoogleLogoPart: Shape {
    let d: String

    func path(in rect: CGRect) -> Path {
        Path(svg: d).applying(CGAffineTransform(scaleX: rect.width / 48, y: rect.height / 48))
    }
}

/// Öffnet die Anmeldung eines Anbieters im Anmeldefenster des Systems (`ASWebAuthenticationSession` über
/// SwiftUI). Das Fenster teilt die Anmeldung mit Safari, ein dort angemeldetes Google-Konto muss man nur
/// bestätigen. Es fängt den Rücksprung `korblo://auth/callback` selbst ab.
@MainActor
final class LoginBrowser {
    private let session: WebAuthenticationSession

    init(session: WebAuthenticationSession) {
        self.session = session
    }

    func open(_ url: URL) async throws -> URL {
        try await session.authenticate(using: url, callbackURLScheme: "korblo", preferredBrowserSession: .shared)
    }
}
