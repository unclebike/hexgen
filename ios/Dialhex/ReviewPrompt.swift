// ReviewPrompt.swift — Ask for an App Store rating at a high point, and rarely
//
// Ratings drive both App Store search rank and conversion, so the app asks, but
// only once a player has finished a few games, only right after a MAIN win or a
// new best, and at most once per app version. iOS adds its own cap (three
// prompts a year) and may show nothing at all. Apple TV has no rating prompt.

#if os(iOS)
import StoreKit
import UIKit

@MainActor
enum ReviewPrompt {
    private static let finishedGamesKey = "dialhex_review_finished_games"
    private static let askedVersionKey = "dialhex_review_asked_version"
    /// Finished games before the first ask, so it never lands on someone's first try.
    static let minimumGames = 5
    /// Lets the game-over screen settle before the sheet appears.
    static let delay = Duration.seconds(2)

    /// Count a finished game, and ask for a rating if it ended on a high.
    static func gameFinished(won: Bool, newBest: Bool) {
        let defaults = UserDefaults.standard
        let finished = defaults.integer(forKey: finishedGamesKey) + 1
        defaults.set(finished, forKey: finishedGamesKey)
        guard won || newBest, finished >= minimumGames else { return }
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
        guard defaults.string(forKey: askedVersionKey) != version else { return }
        Task { @MainActor in
            try? await Task.sleep(for: delay)
            let active = UIApplication.shared.connectedScenes
                .first { $0.activationState == .foregroundActive } as? UIWindowScene
            guard let active else { return }
            defaults.set(version, forKey: askedVersionKey)
            AppStore.requestReview(in: active)
        }
    }
}
#endif
