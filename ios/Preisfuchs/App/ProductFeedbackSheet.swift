import PhotosUI
import PreisfuchsData
import PreisfuchsDomain
import SwiftUI
import UIKit

/// What the product screen opens: a general report or "Angebot ist vorbei" on one offer price.
struct ProductFeedbackRequest: Identifiable {
    let id = UUID()
    let kind: ProductFeedbackKind
    let price: PriceObservation?
}

struct ProductFeedbackSheet: View {
    private enum Field: Hashable { case price, suggestion, message }
    let account: AccountModel
    @State private var model: ProductFeedbackModel
    @State private var pickerItem: PhotosPickerItem?
    @State private var previewImage: UIImage?
    @FocusState private var focusedField: Field?
    @Environment(\.dismiss) private var dismiss

    init(account: AccountModel, service: (any ProductFeedbackServicing)?, product: GroceryProduct,
         request: ProductFeedbackRequest) {
        self.account = account
        // A fresh draft belongs to this presentation; nothing changes what others see.
        _model = State(initialValue: ProductFeedbackModel(service: service, product: product,
                                                          kind: request.kind, price: request.price))
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Metrics.Space.five) {
                    if model.receipt != nil {
                        sentSection
                    } else {
                        productSection
                        accountSection
                        kindSection
                        detailSection
                        messageSection
                        photoSection
                        if let failure = model.failure {
                            errorCard(failure.userMessage)
                        }
                    }
                }
                .padding(.horizontal, Metrics.page)
                .padding(.vertical, Metrics.Space.four)
            }
            .scrollDismissesKeyboard(.interactively)
            .disabled(model.isSending)
            .korbloScreen()
            .navigationTitle("Korrektur melden")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(model.receipt == nil ? "Schließen" : "Fertig") { dismiss() }.disabled(model.isSending)
                }
                ToolbarItemGroup(placement: .keyboard) { Spacer(); Button("Tastatur schließen") { focusedField = nil } }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if model.receipt == nil { submitBar }
            }
            .onChange(of: model.kind) { model.kindChanged() }
            .onChange(of: pickerItem) { _, item in
                guard let item else { return }
                Task { await loadPhoto(item) }
            }
        }
        .tint(AppColors.accent)
        .interactiveDismissDisabled(model.isSending)
        .environment(\.calendar, .preisfuchs)
        .environment(\.timeZone, Calendar.preisfuchs.timeZone)
    }

    private var sentSection: some View {
        ProductSheetSection("Meldung gesendet") {
            Label("Danke! Wir prüfen deine Meldung.", systemImage: "checkmark.circle")
                .korbloText(15, .bold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.savings)
                .accessibilityIdentifier("feedback.sent")
            note("Deine Meldung ändert nichts sofort. Stimmt sie, korrigieren wir die Angaben.")
        }
    }

    private var productSection: some View {
        ProductSheetSection {
            VStack(alignment: .leading, spacing: 2) {
                Text(model.product.name)
                    .font(.display(19))
                    .foregroundStyle(AppColors.ink)
                    .fixedSize(horizontal: false, vertical: true)
                if !model.product.packageSize.isEmpty {
                    Text(model.product.packageSize)
                        .korbloText(13, relativeTo: .footnote)
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
            Text("Melde einen Fehler oder schick uns einen Vorschlag. Wir prüfen jede Meldung, bevor sich etwas ändert.")
                .korbloText(13, relativeTo: .footnote)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private var accountSection: some View {
        ProductSheetSection("Nutzermeldung") {
            if let user = account.user {
                Label("Angemeldet: \(user.email ?? "E-Mail-Konto")", systemImage: "person.crop.circle.badge.checkmark")
            } else {
                Text("Zum Senden bitte mit E-Mail-Code anmelden. Deine Eingaben bleiben hier erhalten.")
                    .fixedSize(horizontal: false, vertical: true)
                NavigationLink { LoginScreen(account: account, purpose: .report) } label: { Text("Mit E-Mail anmelden") }
                    .buttonStyle(.korbloSecondary)
                    .accessibilityIdentifier("feedback.login")
            }
        }
    }

    private var kindSection: some View {
        ProductSheetSection("Was möchtest du melden?") {
            pickerRow("Art") {
                Picker("Art", selection: $model.kind) {
                    ForEach(model.availableKinds) { kind in Text(kind.title).tag(kind) }
                }
                .pickerStyle(.menu)
                .accessibilityIdentifier("feedback.kind")
            }
            if model.usesPrice, !model.selectablePrices.isEmpty {
                ProductRowDivider(leading: 0)
                pickerRow(model.kind.needsOffer ? "Angebot" : "Markt") {
                    Picker(model.kind.needsOffer ? "Angebot" : "Markt", selection: $model.selectedPriceID) {
                        Text(model.kind.needsOffer ? "Bitte auswählen" : "Kein bestimmter Markt").tag(nil as String?)
                        ForEach(model.selectablePrices) { price in
                            Text("\(price.marketName) · \(PriceFormatting.euro(price.price))").tag(Optional(price.id))
                        }
                    }
                    .pickerStyle(.menu)
                    .accessibilityIdentifier("feedback.price")
                }
            }
        }
    }

    /// Zeile „Titel links, Auswahl rechts“; die Auswahl öffnet ein Menü.
    private func pickerRow<P: View>(_ title: String, @ViewBuilder picker: () -> P) -> some View {
        HStack(spacing: Metrics.Space.three) {
            Text(title)
                .korbloText(13, relativeTo: .footnote)
                .foregroundStyle(AppColors.inkSecondary)
                .accessibilityHidden(true)
            Spacer(minLength: Metrics.Space.two)
            picker()
        }
        .frame(minHeight: Metrics.touch)
    }

    @ViewBuilder
    private var detailSection: some View {
        switch model.kind {
        case .price:
            ProductSheetSection("Richtiger Preis in Euro (optional)") {
                TextField("Zum Beispiel 1,79", text: $model.priceText)
                    .keyboardType(.decimalPad)
                    .focused($focusedField, equals: .price)
                    .accessibilityIdentifier("feedback.suggestedPrice")
                    .productField { focusedField = .price }
                if !model.priceText.isEmpty && ProductFeedbackValidation.price(model.priceText) == nil {
                    fieldError(ProductFeedbackFailure.invalidField("suggested_price").userMessage)
                }
            }
        case .offerEndDate:
            ProductSheetSection("Enddatum") {
                DatePicker("Angebot gilt bis", selection: $model.offerEnd,
                           in: ProductFeedbackValidation.dateRange(), displayedComponents: .date)
                    .frame(minHeight: Metrics.touch)
                    .accessibilityIdentifier("feedback.offerEnd")
            }
        case .offerEnded:
            ProductSheetSection {
                Text("Stimmt die Meldung, blenden wir das Angebot aus. Danach zählt wieder der Normalpreis.")
                    .korbloText(13, relativeTo: .footnote)
                    .fixedSize(horizontal: false, vertical: true)
            }
        default:
            if let label = model.kind.suggestionLabel {
                ProductSheetSection("Vorschlag (optional)") {
                    TextField(label, text: $model.suggestedText)
                        .focused($focusedField, equals: .suggestion)
                        .accessibilityIdentifier("feedback.suggestedText")
                        .productField { focusedField = .suggestion }
                    if model.suggestedText.unicodeScalars.count > ProductFeedbackValidation.maxTextLength {
                        fieldError(ProductFeedbackFailure.invalidField("suggested_text").userMessage)
                    }
                }
            }
        }
    }

    private var messageSection: some View {
        ProductSheetSection("Nachricht (optional)") {
            TextField(model.kind == .other ? "Dein Vorschlag" : "Was ist dir aufgefallen?",
                      text: $model.message, axis: .vertical)
                .lineLimit(3...6)
                .focused($focusedField, equals: .message)
                .accessibilityIdentifier("feedback.message")
                .productField { focusedField = .message }
            if model.message.unicodeScalars.count > ProductFeedbackValidation.maxMessageLength {
                fieldError(ProductFeedbackFailure.invalidField("message").userMessage)
            }
        }
    }

    private var photoSection: some View {
        ProductSheetSection("Foto (optional)") {
            Text("Am besten ein Foto vom Produkt oder Preisschild als Beleg. So können wir schneller prüfen.")
                .korbloText(13, relativeTo: .footnote)
                .fixedSize(horizontal: false, vertical: true)
            if let previewImage {
                Image(uiImage: previewImage)
                    .resizable()
                    .scaledToFit()
                    .frame(maxHeight: 180)
                    .clipShape(RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
                    .accessibilityLabel("Ausgewähltes Foto")
            }
            if model.isPreparingPhoto { ProgressView("Foto wird vorbereitet …") }
            PhotosPicker(selection: $pickerItem, matching: .images) {
                Label(model.photo == nil ? "Foto auswählen" : "Anderes Foto wählen", systemImage: "photo")
            }
            .buttonStyle(.korbloSecondary)
            .disabled(model.isPreparingPhoto)
            .accessibilityIdentifier("feedback.photo")
            if model.photo != nil {
                Button(role: .destructive) {
                    pickerItem = nil
                    previewImage = nil
                    model.setPhoto(jpeg: nil)
                } label: {
                    Text("Foto entfernen")
                        .korbloText(14, .bold, relativeTo: .subheadline)
                        .foregroundStyle(AppColors.danger)
                        .frame(maxWidth: .infinity, minHeight: Metrics.touch)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
    }

    private var submitBar: some View {
        ProductBottomBar {
            if account.user != nil, let hint = inputHint {
                Text(hint)
                    .korbloText(13, relativeTo: .footnote)
                    .foregroundStyle(AppColors.inkSecondary)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Button { Task { await model.submit(account: account) } } label: {
                HStack(spacing: Metrics.Space.two) {
                    if model.isSending { ProgressView().tint(AppColors.inkSecondary) }
                    Text(model.isSending ? "Wird gesendet …" : "Meldung senden")
                }
            }
            .buttonStyle(.korbloPrimary)
            .disabled(!model.canSubmit(account: account))
            .accessibilityIdentifier("feedback.submit")
        }
    }

    private func errorCard(_ message: String) -> some View {
        Text(message)
            .korbloText(14, .semibold, relativeTo: .subheadline)
            .foregroundStyle(AppColors.danger)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(Metrics.Inset.row)
            .background(AppColors.dangerSoft, in: RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
            .accessibilityIdentifier("feedback.error")
    }

    private func note(_ text: String) -> some View {
        Text(text)
            .korbloText(13, relativeTo: .footnote)
            .foregroundStyle(AppColors.inkSecondary)
            .fixedSize(horizontal: false, vertical: true)
    }

    private func fieldError(_ text: String) -> some View {
        Text(text)
            .korbloText(13, relativeTo: .footnote)
            .foregroundStyle(AppColors.danger)
            .fixedSize(horizontal: false, vertical: true)
    }

    /// Explains a disabled send button when no field shows the problem itself.
    private var inputHint: String? {
        guard let problem = model.inputProblem,
              problem == .missingContent || problem == .invalidField("observation_id") else { return nil }
        return problem.userMessage
    }

    private func loadPhoto(_ item: PhotosPickerItem) async {
        model.isPreparingPhoto = true
        defer { model.isPreparingPhoto = false }
        guard let data = try? await item.loadTransferable(type: Data.self) else {
            previewImage = nil
            model.photoFailed()
            return
        }
        let jpeg = await Task.detached(priority: .userInitiated) { FeedbackPhotoEncoder.jpeg(from: data) }.value
        // A newer pick or "Foto entfernen" wins.
        guard pickerItem == item else { return }
        guard let jpeg else {
            previewImage = nil
            model.photoFailed()
            return
        }
        model.setPhoto(jpeg: jpeg)
        previewImage = UIImage(data: jpeg)
    }
}

/// Scales a picked image down and re-encodes it as JPEG under 3 MB (drops location metadata).
enum FeedbackPhotoEncoder {
    static func jpeg(from data: Data, maxSide: CGFloat = 2000) -> Data? {
        guard let image = UIImage(data: data), image.size.width > 0, image.size.height > 0 else { return nil }
        let scale = min(1, maxSide / max(image.size.width, image.size.height))
        let size = CGSize(width: (image.size.width * scale).rounded(), height: (image.size.height * scale).rounded())
        let resized = scale < 1 ? (image.preparingThumbnail(of: size) ?? image) : image
        for quality in [0.8, 0.6, 0.4] as [CGFloat] {
            if let jpeg = resized.jpegData(compressionQuality: quality),
               jpeg.count <= ProductFeedbackValidation.maxPhotoBytes { return jpeg }
        }
        return nil
    }
}

/// Ruhige Zeile auf der Produktseite: Fehler melden oder Vorschlag senden.
struct ProductFeedbackButton: View {
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Label("Fehler melden oder Vorschlag senden", systemImage: "exclamationmark.bubble")
        }
        .buttonStyle(.productActionRow)
        .accessibilityIdentifier("feedback.open")
    }
}
