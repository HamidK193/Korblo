import SwiftUI
import UIKit

enum AppColors {
    static let ink = adaptive(0x271F26, 0xFBF0F5)
    static let paper = adaptive(0xFFFCFA, 0x241B22)
    static let soft = adaptive(0xF7EFF0, 0x362731)
    static let border = adaptive(0xE8DCE2, 0x594450)
    static let accent = adaptive(0xAD2345, 0xFFA8BE)
    static let action = Color(red: 173.0 / 255, green: 35.0 / 255, blue: 69.0 / 255)
    static let savings = adaptive(0x276346, 0x9DE0B5)

    private static func adaptive(_ light: UInt32, _ dark: UInt32) -> Color {
        Color(uiColor: UIColor { traits in
            let hex = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(
                red: CGFloat((hex >> 16) & 0xFF) / 255,
                green: CGFloat((hex >> 8) & 0xFF) / 255,
                blue: CGFloat(hex & 0xFF) / 255,
                alpha: 1
            )
        })
    }
}
