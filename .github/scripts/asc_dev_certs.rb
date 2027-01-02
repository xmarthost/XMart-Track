# Removes the Apple Development certificates that earlier CI builds created ("Created via API"). Xcode makes a new
# one on every cloud build (-allowProvisioningUpdates) and Apple allows only a few: when the limit is reached the
# archive fails with "Your account has reached the maximum number of certificates". The App Store distribution
# certificate is never touched; a development certificate made on a Mac by hand is kept too.
require 'spaceship'

Spaceship::ConnectAPI.token = Spaceship::ConnectAPI::Token.create(
  key_id: ENV.fetch('ASC_KEY_ID'),
  issuer_id: ENV.fetch('ASC_ISSUER_ID'),
  filepath: ENV.fetch('ASC_KEY_PATH')
)

certs = Spaceship::ConnectAPI::Certificate.all(filter: { certificateType: 'DEVELOPMENT,IOS_DEVELOPMENT' })
puts "Development certificates: #{certs.size}"
certs.each do |cert|
  made_by_ci = cert.name.to_s.include?('Created via API') || cert.display_name.to_s.include?('Created via API')
  puts "  #{cert.certificate_type}  #{cert.display_name || cert.name}  expires #{cert.expiration_date}  " \
       "#{made_by_ci ? '-> removed' : '(kept)'}"
  next unless made_by_ci

  begin
    cert.delete!
  rescue StandardError => e
    puts "    could not remove: #{e.message.to_s[0, 200]}"
  end
end
