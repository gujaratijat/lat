package com.bhartiedu.portal

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        Reminder.show(context)
        Reminder.schedule(context)      // plan tomorrow's reminder
    }
}
