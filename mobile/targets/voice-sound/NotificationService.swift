import UserNotifications

// Plays the AI voice as the sound of a voice alert (server: NotificatorFirebase.sendSpeech, data xmSoundUrl).
// iOS plays a custom notification sound only from Library/Sounds of the app or its shared (App Group) folder,
// only as WAV/CAF/AIFF and at most 30 seconds. Without the file in time the alert keeps the normal sound.
class NotificationService: UNNotificationServiceExtension {

    private static let group = "group.site.xmarttrack.app"

    var contentHandler: ((UNNotificationContent) -> Void)?
    var bestAttemptContent: UNMutableNotificationContent?
    private var task: URLSessionDownloadTask?

    override func didReceive(_ request: UNNotificationRequest,
                             withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
        self.contentHandler = contentHandler
        bestAttemptContent = (request.content.mutableCopy() as? UNMutableNotificationContent)
        guard let content = bestAttemptContent else {
            contentHandler(request.content)
            return
        }
        guard let link = content.userInfo["xmSoundUrl"] as? String,
              let url = URL(string: link),
              let sounds = Self.soundsFolder() else {
            contentHandler(content)
            return
        }
        // the server names each sound by its text (hash), so a saved one is used again without downloading
        let name = url.lastPathComponent
        let target = sounds.appendingPathComponent(name)
        if FileManager.default.fileExists(atPath: target.path) {
            content.sound = UNNotificationSound(named: UNNotificationSoundName(name))
            contentHandler(content)
            return
        }
        var download = URLRequest(url: url)
        download.timeoutInterval = 20
        task = URLSession.shared.downloadTask(with: download) { [weak self] file, response, _ in
            guard let self = self, let content = self.bestAttemptContent else { return }
            if let file = file, (response as? HTTPURLResponse)?.statusCode == 200 {
                try? FileManager.default.removeItem(at: target)
                if (try? FileManager.default.moveItem(at: file, to: target)) != nil {
                    content.sound = UNNotificationSound(named: UNNotificationSoundName(name))
                    Self.cleanUp(sounds)
                }
            }
            self.finish()
        }
        task?.resume()
    }

    override func serviceExtensionTimeWillExpire() {
        // out of time: the alert shows with the normal sound
        task?.cancel()
        finish()
    }

    private func finish() {
        if let handler = contentHandler, let content = bestAttemptContent {
            contentHandler = nil
            handler(content)
        }
    }

    private static func soundsFolder() -> URL? {
        guard let shared = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) else {
            return nil
        }
        let folder = shared.appendingPathComponent("Library/Sounds", isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        return folder
    }

    // keeps the 200 newest sounds (each is a few hundred KB at most)
    private static func cleanUp(_ folder: URL) {
        let keys: [URLResourceKey] = [.contentModificationDateKey]
        guard let files = try? FileManager.default.contentsOfDirectory(
            at: folder, includingPropertiesForKeys: keys), files.count > 200 else { return }
        let sorted = files.sorted {
            let a = (try? $0.resourceValues(forKeys: Set(keys)).contentModificationDate) ?? .distantPast
            let b = (try? $1.resourceValues(forKeys: Set(keys)).contentModificationDate) ?? .distantPast
            return a > b
        }
        for file in sorted.dropFirst(200) {
            try? FileManager.default.removeItem(at: file)
        }
    }
}
