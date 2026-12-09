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
    let account: AccountModel
    @State private var model: ProductFeedbackModel
    @State private var pickerItem: PhotosPickerItem?
    @State private var previewImage: UIImage?
    @FocusState private var isEditing: Bool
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
            Form {
                Group {
                    if model.receipt != nil {
                        KorbloSection("Meldung gesendet") {
                            Label("Danke! Wir prüfen deine Meldung.", systemImage: "checkmark.circle")
                                .accessibilityIdentifier("feedback.sent")
                            Text("Deine Meldung ändert nichts sofort. Stimmt sie, korrigieren wir die Angaben.")
                                .font(.footnote)
                                .foregroundStyle(AppColors.inkSecondary)
                        }
                    } else {
                        productSection
                        accountSection
                        kindSection
                        detailSection
                        messageSection
                        photoSection
                        if let failure = model.failure {
                            Section {
                                Text(failure.userMessage).foregroundStyle(AppColors.accent).accessibilityIdentifier("feedback.error")
                            }
                        }
                    }
                }
                .listRowBackground(AppColors.card)
            }
            .disabled(model.isSending)
            .korbloScreen()
            .navigationTitle("Korrektur melden")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(model.receipt == nil ? "Schließen" : "Fertig") { dismiss() }.disabled(model.isSending)
                }
                ToolbarItemGroup(placement: .keyboard) { Spacer(); Button("Tastatur schließen") { isEditing = false } }
            }
            .safeAreaInset(edge: .bottom) {
                if model.receipt == nil { submitBar }
            }
            .onChange(of: model.kind) { model.kindChanged() }
            .onChange(of: pickerItem) { _, item in
                guard let item else { return }
                Task { await loadPhoto(item) }
            }
        }
        .interactiveDismissDisabled(model.isSending)
        .environment(\.calendar, .preisfuchs)
        .environment(\.timeZone, Calendar.preisfuchs.timeZone)
    }

    private var productSection: some View {
        Section {
            VStack(alignment: .leading, spacing: 2) {
                Text(model.product.name).font(.headline)
                if !model.product.packageSize.isEmpty {
                    Text(model.product.packageSize).font(.footnote).foregroundStyle(AppColors.inkSecondary)
                }
            }
            Text("Melde einen Fehler oder schick uns einen Vorschlag. Wir prüfen jede Meldung, bevor sich etwas ändert.")
                .font(.footnote)
        }
    }

    private var accountSection: some View {
        KorbloSection("Nutzermeldung") {
            if let user = account.user {
                Label("Angemeldet: \(user.email ?? "E-Mail-Konto")", systemImage: "person.crop.circle.badge.checkmark")
            } else {
                Text("Zum Senden bitte mit E-Mail-Code anmelden. Deine Eingaben bleiben hier erhalten.")
                NavigationLink { LoginScreen(account: account, purpose: .report) } label: { Text("Mit E-Mail anmelden") }
                    .accessibilityIdentifier("feedback.login")
            }
        }
    }

    private var kindSection: some View {
        KorbloSection("Was möchtest du melden?") {
            Picker("Art", selection: $model.kind) {
                ForEach(model.availableKinds) { kind in Text(kind.title).tag(kind) }
            }
            .pickerStyle(.navigationLink)
            .accessibilityIdentifier("feedback.kind")
            if model.usesPrice, !model.selectablePrices.isEmpty {
                Picker(model.kind.needsOffer ? "Angebot" : "Markt", selection: $model.selectedPriceID) {
                    Text(model.kind.needsOffer ? "Bitte auswählen" : "Kein bestimmter Markt").tag(nil as String?)
                    ForEach(model.selectablePrices) { price in
                        Text("\(price.marketName) · \(PriceFormatting.euro(price.price))").tag(Optional(price.id))
                    }
                }
                .pickerStyle(.navigationLink)
                .accessibilityIdentifier("feedback.price")
            }
        }
    }

    @ViewBuilder
    private var detailSection: some View {
        switch model.kind {
        case .price:
            KorbloSection("Richtiger Preis in Euro (optional)") {
                TextField("Zum Beispiel 1,79", text: $model.priceText)
                    .keyboardType(.decimalPad)
                    .focused($isEditing)
                    .accessibilityIdentifier("feedback.suggestedPrice")
                if !model.priceText.isEmpty && ProductFeedbackValidation.price(model.priceText) == nil {
                    Text(ProductFeedbackFailure.invalidField("suggested_price").userMessage)
                        .font(.footnote).foregroundStyle(AppColors.accent)
                }
            }
        case .offerEndDate:
            KorbloSection("Enddatum") {
                DatePicker("Angebot gilt bis", selection: $model.offerEnd,
                           in: ProductFeedbackValidation.dateRange(), displayedComponents: .date)
                    .accessibilityIdentifier("feedback.offerEnd")
            }
        case .offerEnded:
            Section {
                Text("Stimmt die Meldung, blenden wir das Angebot aus. Danach zählt wieder der Normalpreis.")
                    .font(.footnote)
            }
        default:
            if let label = model.kind.suggestionLabel {
                KorbloSection("Vorschlag (optional)") {
                    TextField(label, text: $model.suggestedText)
                        .focused($isEditing)
                        .accessibilityIdentifier("feedback.suggestedText")
                    if model.suggestedText.unicodeScalars.count > ProductFeedbackValidation.maxTextLength {
                        Text(ProductFeedbackFailure.invalidField("suggested_text").userMessage)
                            .font(.footnote).foregroundStyle(AppColors.accent)
                    }
                }
            }
        }
    }

    private var messageSection: some View {
        KorbloSection("Nachricht (optional)") {
            TextField(model.kind == .other ? "Dein Vorschlag" : "Was ist dir aufgefallen?",
                      text: $model.message, axis: .vertical)
                .lineLimit(3...6)
                .focused($isEditing)
                .accessibilityIdentifier("feedback.message")
            if model.message.unicodeScalars.count > ProductFeedbackValidation.maxMessageLength {
                Text(ProductFeedbackFailure.invalidField("message").userMessage)
                    .font(.footnote).foregroundStyle(AppColors.accent)
            }
        }
    }

    private var photoSection: some View {
        KorbloSection("Foto (optional)") {
            Text("Am besten ein Foto vom Produkt oder Preisschild als Beleg. So können wir schneller prüfen.")
                .font(.footnote)
            if let previewImage {
                Image(uiImage: previewImage)
                    .resizable()
                    .scaledToFit()
                    .frame(maxHeight: 180)
                    .clipShape(RoundedRectangle(cornerRadius: 10))
                    .accessibilityLabel("Ausgewähltes Foto")
            }
            if model.isPreparingPhoto { ProgressView("Foto wird vorbereitet …") }
            PhotosPicker(selection: $pickerItem, matching: .images) {
                Label(model.photo == nil ? "Foto auswählen" : "Anderes Foto wählen", systemImage: "photo")
            }
            .disabled(model.isPreparingPhoto)
            .accessibilityIdentifier("feedback.photo")
            if model.photo != nil {
                Button(role: .destructive) {
                    pickerItem = nil
                    previewImage = nil
                    model.setPhoto(jpeg: nil)
                } label: {
                    Text("Foto entfernen").foregroundStyle(AppColors.accent)
                }
            }
        }
    }

    private var submitBar: some View {
        VStack(spacing: 8) {
            if account.user != nil, let hint = inputHint {
                Text(hint).font(.footnote).foregroundStyle(AppColors.inkSecondary).multilineTextAlignment(.center)
            }
            Button { Task { await model.submit(account: account) } } label: {
                HStack {
                    if model.isSending { ProgressView() }
                    Text(model.isSending ? "Wird gesendet …" : "Meldung senden")
                }
                .frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(.borderedProminent)
            .tint(AppColors.action)
            .disabled(!model.canSubmit(account: account))
            .accessibilityIdentifier("feedback.submit")
        }
        .padding()
        .background(.regularMaterial)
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

/// Clear but secondary entry point on the product screen.
struct ProductFeedbackButton: View {
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Label("Fehler melden oder Vorschlag senden", systemImage: "exclamationmark.bubble")
                .frame(maxWidth: .infinity, minHeight: 44)
        }
        .buttonStyle(.bordered)
        .tint(AppColors.accent)
        .accessibilityIdentifier("feedback.open")
    }
}
