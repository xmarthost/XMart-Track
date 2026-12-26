# Prints what App Store Connect has for XMart Track (version, build, texts, screenshots, review info),
# without secrets. With ATTACH_BUILD=1 it also picks the newest processed build of the version that is
# being prepared. Used by .github/workflows/ios-appstore-listing.yml.
require 'spaceship'

BUNDLE_ID = 'site.xmarttrack.app'

def safe(label)
  yield
rescue StandardError => e
  puts "  #{label}: could not read (#{e.class}: #{e.message.to_s[0, 200]})"
end

Spaceship::ConnectAPI.token = Spaceship::ConnectAPI::Token.create(
  key_id: ENV.fetch('ASC_KEY_ID'),
  issuer_id: ENV.fetch('ASC_ISSUER_ID'),
  filepath: ENV.fetch('ASC_KEY_PATH')
)

app = Spaceship::ConnectAPI::App.find(BUNDLE_ID)
abort "App with bundle ID #{BUNDLE_ID} not found in App Store Connect" unless app
puts "App: #{app.name}  (Apple ID #{app.id}, SKU #{app.sku})"

safe('app info') do
  info = app.fetch_edit_app_info || app.fetch_live_app_info
  if info
    puts "App info: state #{info.app_store_state}, primary category #{info.primary_category&.id || '-'}, " \
         "secondary #{info.secondary_category&.id || '-'}"
  end
end

builds = []
safe('builds') do
  builds = Spaceship::ConnectAPI::Build.all(app_id: app.id, sort: '-uploadedDate', includes: 'preReleaseVersion')
  puts "Builds (#{builds.size}):"
  builds.first(10).each do |b|
    puts "  #{b.app_version} (#{b.version})  #{b.processing_state}  uploaded #{b.uploaded_date}  " \
         "expired=#{b.expired}"
  end
end

versions = []
safe('versions') do
  versions = app.get_app_store_versions(includes: 'build')
  puts "App Store versions (#{versions.size}):"
  versions.each do |v|
    build = v.build ? "#{v.build.version}" : 'none'
    puts "  #{v.version_string}  state #{v.app_store_state}  build #{build}  release #{v.release_type}"
  end
end

# only by hand (submit = true): an older version still waiting for review is taken back from review and
# renamed to VERSION (Apple allows one version in preparation), so the new build can go instead
if ENV['ENSURE_VERSION'].to_s != '' && versions.none? { |v| v.version_string == ENV['ENSURE_VERSION'] }
  safe('replace waiting version') do
    waiting = app.get_in_progress_review_submissions(platform: 'IOS')
    waiting.each do |sub|
      next unless sub.state == 'WAITING_FOR_REVIEW'
      sub.cancel_submission
      puts "Took the waiting submission back from App Review (#{sub.id})."
    end
    old = nil
    24.times do
      versions = app.get_app_store_versions(includes: 'build')
      old = versions.find { |v| %w[PREPARE_FOR_SUBMISSION DEVELOPER_REJECTED REJECTED].include?(v.app_store_state) }
      break if old || waiting.empty?
      sleep 5
    end
    if old && old.version_string != ENV['ENSURE_VERSION']
      old.update(attributes: { version_string: ENV['ENSURE_VERSION'] })
      puts "Renamed version #{old.version_string} to #{ENV['ENSURE_VERSION']}."
      versions = app.get_app_store_versions(includes: 'build')
    end
  end
end

# only by hand (submit = true): make the App Store version for VERSION when it does not exist yet
if ENV['ENSURE_VERSION'].to_s != '' && versions.none? { |v| v.version_string == ENV['ENSURE_VERSION'] }
  safe('new version') do
    app.ensure_version!(ENV['ENSURE_VERSION'], platform: 'IOS')
    versions = app.get_app_store_versions(includes: 'build')
    puts "Made App Store version #{ENV['ENSURE_VERSION']}."
  end
end

editable = versions.find do |v|
  %w[PREPARE_FOR_SUBMISSION READY_FOR_REVIEW DEVELOPER_REJECTED REJECTED METADATA_REJECTED INVALID_BINARY].include?(v.app_store_state) &&
    (ENV['ENSURE_VERSION'].to_s == '' || v.version_string == ENV['ENSURE_VERSION'])
end

shown = editable || versions.first
if shown && !editable
  puts "Newest version (read only): #{shown.version_string} (#{shown.app_store_state})"
  safe('texts and screenshots') do
    shown.get_app_store_version_localizations.each do |loc|
      puts "  Language #{loc.locale}: description #{loc.description.to_s.length} chars, keywords #{loc.keywords.to_s.length} chars"
      sets = loc.get_app_screenshot_sets
      puts '    screenshots: none' if sets.empty?
      sets.each { |set| puts "    screenshots #{set.screenshot_display_type}: #{(set.app_screenshots || []).size}" }
    end
  end
  safe('review information') do
    review = shown.fetch_app_store_review_detail
    puts "  Review info: sign-in required #{review&.demo_account_required}, demo user #{review&.demo_account_name.to_s.empty? ? 'missing' : 'filled'}, notes #{review&.notes.to_s.length} chars"
  end
end

if editable
  puts "Version being prepared: #{editable.version_string} (#{editable.app_store_state})"

  safe('texts and screenshots') do
    editable.get_app_store_version_localizations.each do |loc|
      puts "  Language #{loc.locale}:"
      puts "    description: #{loc.description.to_s.length} chars, keywords: #{loc.keywords.to_s.length} chars, " \
           "promotional text: #{loc.promotional_text.to_s.length} chars"
      puts "    support URL: #{loc.support_url || '-'}, marketing URL: #{loc.marketing_url || '-'}"
      sets = loc.get_app_screenshot_sets
      puts '    screenshots: none' if sets.empty?
      sets.each do |set|
        puts "    screenshots #{set.screenshot_display_type}: #{(set.app_screenshots || []).size}"
      end
    end
  end

  safe('review information') do
    review = editable.fetch_app_store_review_detail
    if review
      puts "  Review info: contact #{review.contact_first_name.to_s.empty? ? 'missing' : 'filled'}, " \
           "phone #{review.contact_phone.to_s.empty? ? 'missing' : 'filled'}, " \
           "email #{review.contact_email.to_s.empty? ? 'missing' : 'filled'}, " \
           "sign-in required #{review.demo_account_required}, " \
           "demo user #{review.demo_account_name.to_s.empty? ? 'missing' : 'filled'}, " \
           "demo password #{review.demo_account_password.to_s.empty? ? 'missing' : 'filled'}, " \
           "notes #{review.notes.to_s.length} chars"
    else
      puts '  Review info: not filled'
    end
  end

  if ENV['NOTES_FILE'].to_s != ''
    safe('review notes') do
      notes = File.read(ENV['NOTES_FILE']).strip
      review = editable.fetch_app_store_review_detail
      if review
        review.update(attributes: { notes: notes })
        puts "  Review notes saved (#{notes.length} chars); demo login left as it was."
      else
        puts '  No review information on this version yet: notes not saved.'
      end
    end
  end

  if ENV['ATTACH_BUILD'] == '1'
    safe('attach build') do
      pick = builds.find { |b| b.app_version == editable.version_string && b.processing_state == 'VALID' && !b.expired }
      if pick.nil?
        puts "  No processed build #{editable.version_string} yet: build not attached."
      elsif editable.build&.id == pick.id
        puts "  Build #{pick.app_version} (#{pick.version}) is already attached."
      else
        editable.select_build(build_id: pick.id)
        puts "  Attached build #{pick.app_version} (#{pick.version})."
      end
    end
  end

  if ENV['WHATS_NEW_FILE'].to_s != ''
    safe("what's new") do
      text = File.read(ENV['WHATS_NEW_FILE']).strip
      editable.get_app_store_version_localizations.each do |loc|
        loc.update(attributes: { whats_new: text })
        puts "  What's New saved for #{loc.locale} (#{text.length} chars)."
      end
    end
  end

  # only by hand (submit = true): send the version with its build to App Review, released after approval
  if ENV['SUBMIT'] == '1'
    editable = app.get_app_store_versions(includes: 'build').find { |v| v.id == editable.id } || editable
    abort '  No build attached: cannot submit.' unless editable.build
    editable.update(attributes: { release_type: 'AFTER_APPROVAL' })
    submission = app.get_ready_review_submission(platform: 'IOS') ||
                 app.create_review_submission(platform: 'IOS')
    unless submission.items&.any?
      submission.add_app_store_version_to_review_items(app_store_version_id: editable.id)
    end
    submission.submit_for_review
    puts "  Submitted #{editable.version_string} (build #{editable.build.version}) for App Review."
  end
else
  puts 'No version is being prepared (nothing in "Prepare for Submission").'
  abort '  Nothing to submit.' if ENV['SUBMIT'] == '1'
end
