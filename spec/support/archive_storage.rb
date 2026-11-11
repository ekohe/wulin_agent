# frozen_string_literal: true

# The tests clear their attachments (ArchiveService.reset!), so they keep them
# apart from the dummy app's development server, which reads the same tmp.
WulinAgent::ArchiveService.singleton_class.prepend(Module.new do
  private def storage_root = Rails.root.join("tmp/wulin_agent/test_archives")
end)
