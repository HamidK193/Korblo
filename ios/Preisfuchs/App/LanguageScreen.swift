import SwiftUI

struct LanguageScreen: View {
    @AppStorage(LanguagePreference.storageKey) private var selection = LanguagePreference.system
    @Environment(\.appLanguage) private var language

    var body: some View {
        ProfilePage {
            KorbloGroup {
                ForEach(LanguagePreference.allCases) { option in
                    Button { selection = option } label: {
                        KorbloRow(option.title(in: language), verbatimTitle: true,
                                  divider: option != LanguagePreference.allCases.last) {
                            if option == selection {
                                Image(systemName: "checkmark")
                                    .foregroundStyle(AppColors.accent)
                                    .accessibilityHidden(true)
                            }
                        }
                    }
                    .buttonStyle(.profileRow)
                    .accessibilityAddTraits(option == selection ? .isSelected : [])
                    .accessibilityIdentifier("language.\(option.rawValue)")
                }
            }
        }
        .navigationTitle(language.text("profile.language", fallback: "Sprache"))
        .navigationBarTitleDisplayMode(.inline)
    }
}
