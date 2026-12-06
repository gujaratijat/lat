package com.bhartiedu.portal

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** After a phone restart (or app update) the alarm is gone, so set it again. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) { Reminder.schedule(context) }
}
