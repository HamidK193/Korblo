import SwiftUI

struct SearchField: View {
    @Binding var text: String

    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: "magnifyingglass")
                .foregroundStyle(AppColors.accent)
                .accessibilityHidden(true)
            TextField("Lebensmittel suchen", text: $text, prompt: Text("Produkt oder Marke suchen"))
                .font(.body.weight(.medium))
                .accessibilityLabel("Lebensmittel suchen")
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
            if !text.isEmpty {
                Button {
                    text = ""
                } label: {
                    Image(systemName: "xmark.circle.fill")
                        .foregroundStyle(AppColors.inkSecondary)
                        .frame(minWidth: 44, minHeight: 44)
                }
                .accessibilityLabel("Suche löschen")
            }
        }
        .padding(.horizontal, 14)
        .frame(minHeight: 52)
        .background(AppColors.soft, in: RoundedRectangle(cornerRadius: 16))
    }
}

