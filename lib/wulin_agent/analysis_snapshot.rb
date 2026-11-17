# frozen_string_literal: true

module WulinAgent
  # Page counts and grouped host totals must share one database snapshot.
  # An existing transaction cannot be upgraded after its first query.
  module AnalysisSnapshot
    def self.read(connection)
      unless connection.adapter_name == "PostgreSQL"
        raise ArgumentError, "This database needs a host analysis provider for consistent counts"
      end

      if connection.transaction_open?
        isolation = connection.select_value("SHOW transaction_isolation")
        unless ["repeatable read", "serializable"].include?(isolation)
          raise ArgumentError, "Analysis requires repeatable read or serializable isolation; the existing transaction is #{isolation}. Run outside it or use a host aggregate provider."
        end
        yield isolation.tr(" ", "_")
      else
        connection.transaction(isolation: :repeatable_read) { yield "repeatable_read" }
      end
    end
  end
end
